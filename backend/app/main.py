import socket

import jwt
from datetime import date
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, text
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import COOKIE_SECURE, HOST_IP, JWT_MINUTES, MAX_ATTEMPTS
from .models import Base, Claim, Item, SessionLocal, User, engine
from .security import (check_password, decrypt, encrypt, hash_password,
                       make_token, read_token, same_secret)

CATEGORIES = ['Electronics', 'ID Cards', 'Keys', 'Bags', 'Books', 'Clothing', 'Other']

try:
    Base.metadata.create_all(engine)
except Exception:
    pass  # database not ready yet; the seed script creates the tables

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
api = APIRouter(prefix='/api/v1')


# ---------- consistent JSON responses and safe error handlers ----------
def ok(data=None, status=200):
    return JSONResponse({'success': True, 'data': data}, status_code=status)


@app.exception_handler(StarletteHTTPException)
async def http_error(request, exc):
    return JSONResponse({'success': False, 'error': str(exc.detail)}, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    # Only field name and message. Never echo the submitted value (it may be a phone number).
    details = [{'field': '.'.join(str(p) for p in e['loc'][1:]), 'message': e['msg']}
               for e in exc.errors()]
    return JSONResponse({'success': False, 'error': 'Validation failed', 'details': details},
                        status_code=400)


@app.exception_handler(Exception)
async def server_error(request, exc):
    return JSONResponse({'success': False, 'error': 'Internal server error'}, status_code=500)


# ---------- input models (server-side validation) ----------
class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern='^[A-Za-z0-9_]+$')
    email: str = Field(max_length=120, pattern='^[^@ ]+@[^@ ]+[.][^@ ]+$')
    password: str = Field(min_length=8, max_length=64)


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=64)


class PasswordIn(BaseModel):
    old_password: str = Field(min_length=1, max_length=64)
    new_password: str = Field(min_length=8, max_length=64)


class ItemIn(BaseModel):
    category: str
    title: str = Field(min_length=3, max_length=100)
    description: str = Field(min_length=3, max_length=1000)
    location: str = Field(min_length=2, max_length=100)
    date_occurred: date
    secret_detail: str = Field(min_length=2, max_length=100)
    contact_phone: str = Field(pattern='^[0-9+ -]{7,20}$')


class ItemUpdate(BaseModel):
    title: str = Field(min_length=3, max_length=100)
    description: str = Field(min_length=3, max_length=1000)
    location: str = Field(min_length=2, max_length=100)


class ClaimIn(BaseModel):
    answer: str = Field(min_length=1, max_length=100)


# ---------- helpers and dependencies ----------
def my_ip():
    if HOST_IP != 'auto':
        return HOST_IP
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))  # sends nothing, only picks the outgoing interface
        return s.getsockname()[0]
    except Exception:
        return 'unknown'
    finally:
        s.close()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def current_user(request: Request, db=Depends(get_db)):
    token = request.cookies.get('access_token')
    if not token:
        raise HTTPException(401, 'Not logged in')
    try:
        data = read_token(token)
    except jwt.PyJWTError:
        raise HTTPException(401, 'Invalid or expired token')
    user = db.get(User, int(data['sub']))
    if user is None:
        raise HTTPException(401, 'Unknown user')
    return user


def admin_only(user=Depends(current_user)):
    if user.role != 'admin':
        raise HTTPException(403, 'Admins only')
    return user


def item_public(i, my_id):
    # The ONLY way items leave the API. It has no secret and no phone field, by design.
    return {'id': i.id, 'category': i.category, 'title': i.title,
            'description': i.description, 'location': i.location,
            'date_occurred': i.date_occurred.isoformat(), 'status': i.status,
            'is_mine': i.owner_id == my_id}


def find_item(db, item_id):
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(404, 'Item not found')
    return item


def has_solved(db, item_id, user_id):
    q = select(Claim).where(Claim.item_id == item_id, Claim.claimant_id == user_id,
                            Claim.is_correct.is_(True))
    return db.execute(q).first() is not None


# ---------- health ----------
@api.get('/health')
def health(db=Depends(get_db)):
    try:
        db.execute(text('SELECT 1'))
        reachable = True
    except Exception:
        reachable = False
    return ok({'hostname': socket.gethostname(), 'ip': my_ip(), 'db_reachable': reachable})


# ---------- auth ----------
@api.post('/auth/register')
def register(body: RegisterIn, db=Depends(get_db)):
    q = select(User).where((User.username == body.username) | (User.email == body.email))
    if db.execute(q).first():
        raise HTTPException(400, 'Username or email already used')
    db.add(User(username=body.username, email=body.email,
                password_hash=hash_password(body.password), role='user'))
    db.commit()
    return ok({'message': 'Registered'}, 201)


@api.post('/auth/login')
def login(body: LoginIn, db=Depends(get_db)):
    user = db.execute(select(User).where(User.username == body.username)).scalar_one_or_none()
    if user is None or not check_password(body.password, user.password_hash):
        raise HTTPException(401, 'Wrong username or password')
    resp = ok({'username': user.username, 'role': user.role})
    resp.set_cookie('access_token', make_token(user.id, user.role), max_age=JWT_MINUTES * 60,
                    httponly=True, secure=COOKIE_SECURE, samesite='strict', path='/')
    return resp


@api.post('/auth/logout')
def logout():
    resp = ok({'message': 'Logged out'})
    resp.delete_cookie('access_token', path='/')
    return resp


@api.get('/auth/me')
def me(user=Depends(current_user)):
    return ok({'username': user.username, 'role': user.role})


@api.patch('/auth/password')
def change_password(body: PasswordIn, user=Depends(current_user), db=Depends(get_db)):
    if not check_password(body.old_password, user.password_hash):
        raise HTTPException(400, 'Old password is wrong')
    user.password_hash = hash_password(body.new_password)
    db.commit()
    return ok({'message': 'Password changed'})


# ---------- items ----------
@api.post('/items')
def create_item(body: ItemIn, user=Depends(current_user), db=Depends(get_db)):
    if body.category not in CATEGORIES:
        raise HTTPException(400, 'Unknown category')
    item = Item(owner_id=user.id, category=body.category, title=body.title,
                description=body.description, location=body.location,
                date_occurred=body.date_occurred,
                secret_detail_encrypted=encrypt(body.secret_detail),
                contact_phone_encrypted=encrypt(body.contact_phone))
    db.add(item)
    db.commit()
    return ok(item_public(item, user.id), 201)


@api.get('/items')
def list_items(user=Depends(current_user), db=Depends(get_db)):
    rows = db.execute(select(Item).order_by(Item.id.desc())).scalars().all()
    return ok([item_public(i, user.id) for i in rows])


# '/items/mine' must be declared BEFORE '/items/{item_id}', otherwise 'mine' is read as an id.
@api.get('/items/mine')
def my_items(user=Depends(current_user), db=Depends(get_db)):
    q = select(Item).where(Item.owner_id == user.id).order_by(Item.id.desc())
    return ok([item_public(i, user.id) for i in db.execute(q).scalars().all()])


@api.get('/items/{item_id}')
def get_item(item_id: int, user=Depends(current_user), db=Depends(get_db)):
    return ok(item_public(find_item(db, item_id), user.id))


@api.put('/items/{item_id}')
def update_item(item_id: int, body: ItemUpdate, user=Depends(current_user), db=Depends(get_db)):
    item = find_item(db, item_id)
    if item.owner_id != user.id:
        raise HTTPException(403, 'Not your item')
    item.title, item.description, item.location = body.title, body.description, body.location
    db.commit()
    return ok(item_public(item, user.id))


@api.delete('/items/{item_id}')
def delete_item(item_id: int, user=Depends(current_user), db=Depends(get_db)):
    item = find_item(db, item_id)
    if item.owner_id != user.id:
        raise HTTPException(403, 'Not your item')
    db.execute(delete(Claim).where(Claim.item_id == item_id))
    db.delete(item)
    db.commit()
    return ok({'message': 'Deleted'})


@api.post('/items/{item_id}/claim')
def claim(item_id: int, body: ClaimIn, user=Depends(current_user), db=Depends(get_db)):
    # Lock the item row so two parallel guesses cannot both pass the attempt check.
    item = db.execute(select(Item).where(Item.id == item_id).with_for_update()).scalar_one_or_none()
    if item is None:
        raise HTTPException(404, 'Item not found')
    if item.owner_id == user.id:
        raise HTTPException(403, 'You cannot claim your own item')
    if has_solved(db, item_id, user.id):
        return ok({'correct': True, 'phone': decrypt(item.contact_phone_encrypted)})
    if item.status != 'open':
        raise HTTPException(400, 'This item is no longer open')
    wrong = db.execute(select(func.count()).select_from(Claim).where(
        Claim.item_id == item_id, Claim.claimant_id == user.id,
        Claim.is_correct.is_(False))).scalar_one()
    if wrong >= MAX_ATTEMPTS:
        raise HTTPException(429, 'Too many wrong attempts for this item')
    good = same_secret(body.answer, decrypt(item.secret_detail_encrypted))
    db.add(Claim(item_id=item_id, claimant_id=user.id, is_correct=good))
    if good:
        item.status = 'claimed'
    db.commit()
    if good:
        return ok({'correct': True, 'phone': decrypt(item.contact_phone_encrypted)})
    return ok({'correct': False, 'attempts_left': MAX_ATTEMPTS - wrong - 1})


@api.get('/items/{item_id}/contact')
def contact(item_id: int, user=Depends(current_user), db=Depends(get_db)):
    item = find_item(db, item_id)
    if not has_solved(db, item_id, user.id):
        raise HTTPException(403, 'Claim this item first')
    return ok({'phone': decrypt(item.contact_phone_encrypted)})


# ---------- admin (admins never see secrets or phones) ----------
@api.get('/admin/items')
def admin_items(admin=Depends(admin_only), db=Depends(get_db)):
    rows = db.execute(select(Item).order_by(Item.id.desc())).scalars().all()
    return ok([item_public(i, admin.id) for i in rows])


@api.delete('/admin/items/{item_id}')
def admin_delete(item_id: int, admin=Depends(admin_only), db=Depends(get_db)):
    item = find_item(db, item_id)
    db.execute(delete(Claim).where(Claim.item_id == item_id))
    db.delete(item)
    db.commit()
    return ok({'message': 'Removed'})


app.include_router(api)
