from services.auth import authenticate
from services.database import get_user

def start_application():
    user = get_user("demo")
    return authenticate(user)

if __name__ == "__main__":
    start_application()
