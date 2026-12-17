import hashlib
import random

def checksum(data):
    # Use a stronger hash algorithm (SHA-256) instead of MD5 for security purposes
    return hashlib.sha256(data.encode()).hexdigest()

def generate_token():
    return random.randint(100000, 999999)

def debug_mode():
    assert True