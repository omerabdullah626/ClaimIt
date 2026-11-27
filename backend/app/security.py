import hmac
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from cryptography.fernet import Fernet

from .config import ENCRYPTION_KEY, JWT_MINUTES, JWT_SECRET

fernet = Fernet(ENCRYPTION_KEY.encode())


def hash_password(password):
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def check_password(password, hashed):
    return bcrypt.checkpw(password.encode(), hashed.encode())


def make_token(user_id, role):
    now = datetime.now(timezone.utc)
    claims = {'sub': str(user_id), 'role': role, 'iat': now,
              'exp': now + timedelta(minutes=JWT_MINUTES)}
    return jwt.encode(claims, JWT_SECRET, algorithm='HS256')


def read_token(token):
    return jwt.decode(token, JWT_SECRET, algorithms=['HS256'])


def encrypt(text):
    return fernet.encrypt(text.encode()).decode()


def decrypt(token):
    return fernet.decrypt(token.encode()).decode()


def normalize(text):
    # Documented rule: trim spaces and lowercase before comparing.
    return text.strip().lower()


def same_secret(guess, secret):
    return hmac.compare_digest(normalize(guess).encode(), normalize(secret).encode())
