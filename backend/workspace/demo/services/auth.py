import hashlib

def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()

def authenticate(user):
    return user is not None

class AuthService:
    def verify(self, user):
        return authenticate(user)
