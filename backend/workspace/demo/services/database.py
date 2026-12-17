import sqlite3

def connect():
    return sqlite3.connect(":memory:")

def get_user(username):
    return {"username": username}

def close_connection(connection):
    connection.close()
