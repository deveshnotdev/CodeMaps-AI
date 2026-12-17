from services.auth import authenticate

def test_authenticate():
    assert authenticate({"username": "demo"})

def test_invalid_user():
    assert not authenticate(None)
