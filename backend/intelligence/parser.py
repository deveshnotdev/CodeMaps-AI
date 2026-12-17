
import ast
from pathlib import Path

IGNORED = {
    "venv", ".venv", ".git", "__pycache__",
    "node_modules", "dist", "build"
}


def analyze_repository(root_path):
    root = Path(root_path).resolve()

    nodes = []
    edges = []
    symbols = {}
    pending_calls = []
    pending_imports = []
    modules = {}
    seen = set()

    def add_node(node_id, label, kind, **extra):
        if node_id not in seen:
            seen.add(node_id)
            nodes.append({
                "id": node_id,
                "label": label,
                "type": kind,
                **extra
            })

    def add_edge(source, target, relation):
        edges.append({
            "id": f"e-{len(edges)}",
            "source": source,
            "target": target,
            "relation": relation
        })

    add_node("root", root.name, "repository")

    for file in sorted(root.rglob("*.py")):
        if file.is_symlink():
            continue

        relative = file.relative_to(root)

        if any(part in IGNORED for part in relative.parts):
            continue

        path = relative.as_posix()
        file_id = f"file:{path}"
        parent_id = "root"

        for i in range(1, len(relative.parts)):
            folder = "/".join(relative.parts[:i])
            folder_id = f"folder:{folder}"

            if folder_id not in seen:
                add_node(
                    folder_id,
                    relative.parts[i - 1],
                    "folder",
                    path=folder
                )
                add_edge(parent_id, folder_id, "contains")

            parent_id = folder_id

        try:
            source = file.read_text(
                encoding="utf-8", errors="replace"
            )
        except OSError:
            continue

        add_node(
            file_id,
            file.name,
            "file",
            path=path,
            lines=len(source.splitlines())
        )

        add_edge(parent_id, file_id, "contains")

        module = ".".join(relative.with_suffix("").parts)

        if module.endswith(".__init__"):
            module = module[:-9]

        modules[module] = file_id

        try:
            tree = ast.parse(source)
        except SyntaxError:
            continue

        class Visitor(ast.NodeVisitor):
            def __init__(self):
                self.scope = [file_id]

            def visit_ClassDef(self, node):
                node_id = (
                    f"class:{path}:{node.name}:{node.lineno}"
                )

                add_node(
                    node_id, node.name, "class",
                    path=path,
                    line=node.lineno,
                    end_line=node.end_lineno
                )

                add_edge(
                    self.scope[-1], node_id, "contains"
                )

                self.scope.append(node_id)
                self.generic_visit(node)
                self.scope.pop()

            def visit_FunctionDef(self, node):
                node_id = (
                    f"function:{path}:{node.name}:{node.lineno}"
                )

                add_node(
                    node_id, node.name, "function",
                    path=path,
                    line=node.lineno,
                    end_line=node.end_lineno
                )

                symbols.setdefault(node.name, []).append(node_id)

                add_edge(
                    self.scope[-1], node_id, "contains"
                )

                self.scope.append(node_id)
                self.generic_visit(node)
                self.scope.pop()

            visit_AsyncFunctionDef = visit_FunctionDef

            def visit_Import(self, node):
                for alias in node.names:
                    pending_imports.append(
                        (self.scope[-1], alias.name)
                    )

            def visit_ImportFrom(self, node):
                if node.module and node.level == 0:
                    pending_imports.append(
                        (self.scope[-1], node.module)
                    )

            def visit_Call(self, node):
                if isinstance(node.func, ast.Name):
                    pending_calls.append(
                        (self.scope[-1], node.func.id)
                    )

                self.generic_visit(node)

        Visitor().visit(tree)

    for source_id, module in pending_imports:
        if module in modules:
            add_edge(
                source_id, modules[module], "imports"
            )
        else:
            import_id = f"import:{module}"
            add_node(import_id, module, "import")
            add_edge(source_id, import_id, "imports")

    for source_id, name in pending_calls:
        candidates = symbols.get(name, [])

        if len(candidates) == 1:
            add_edge(
                source_id,
                candidates[0],
                "possible_call"
            )

    return {
        "repository": root.name,
        "nodes": nodes,
        "edges": edges,
        "stats": {
            "files": sum(
                n["type"] == "file" for n in nodes
            ),
            "folders": sum(
                n["type"] == "folder" for n in nodes
            ),
            "functions": sum(
                n["type"] == "function" for n in nodes
            ),
            "classes": sum(
                n["type"] == "class" for n in nodes
            ),
            "imports": sum(
                n["type"] == "import" for n in nodes
            ),
            "connections": len(edges)
        }
    }
