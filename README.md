# CodeMaps AI

Google Maps for your source code.

## Overview
CodeMaps AI is an interactive code intelligence and AI-assisted security remediation platform that helps developers explore source code, identify vulnerabilities and generate targeted security patches.

## Features
- Interactive repository mapping
- Architecture and dependency visualisation
- Searchable source code navigation
- Component inspector
- Security heatmap
- Bandit vulnerability detection
- GPT-OSS-120B powered patch generation
- Original and corrected source code comparison
- Syntax validation and security rescanning
- Automatic rollback when finding counts do not improve

## Technology Stack
- React, TypeScript, Vite
- React Flow, ELK.js, Monaco Editor
- Python, FastAPI, NetworkX
- Python AST, Bandit
- Groq API, GPT-OSS-120B

## Backend Setup
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt

Create a .env file containing:
GROQ_API_KEY=your_key
GROQ_MODEL=openai/gpt-oss-120b

Run:
python -m uvicorn main:app --port 8000

## Frontend Setup
cd frontend
npm install
npm run dev

Open http://localhost:5173

## Data Sources
The application uses a bundled Python demonstration repository.
Code relationships are extracted using Python AST.
Security findings are generated using Bandit.

## Limitations
The current MVP supports the bundled Python repository.
Verification uses syntax validation and security rescanning,
not comprehensive functional testing.
Rollback backups are stored in memory.
Source code is transmitted to Groq during AI remediation.
Use non-sensitive demonstration code only.

## Author
Devesh Kichak

Built for the Rishabh iTech Internship Assessment 2026.
