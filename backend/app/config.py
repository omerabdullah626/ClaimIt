import os


def env(name, default=None, required=False):
    value = os.environ.get(name, default)
    if required and not value:
        raise RuntimeError('Missing environment variable ' + name)
    return value


DATABASE_URL = os.environ.get('DATABASE_URL')
if not DATABASE_URL:
    DATABASE_URL = 'postgresql+psycopg2://{}:{}@{}:{}/{}'.format(
        env('DB_USER', 'proveit'),
        env('DB_PASSWORD', required=True),
        env('DB_HOST', '127.0.0.1'),
        env('DB_PORT', '5432'),
        env('DB_NAME', 'proveit'),
    )

JWT_SECRET = env('JWT_SECRET', required=True)
ENCRYPTION_KEY = env('ENCRYPTION_KEY', required=True)
HOST_IP = env('HOST_IP', 'auto')
COOKIE_SECURE = env('COOKIE_SECURE', 'true').lower() == 'true'
JWT_MINUTES = int(env('JWT_MINUTES', '30'))
MAX_ATTEMPTS = 3
