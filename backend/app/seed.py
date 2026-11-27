import os
import secrets
from datetime import date, timedelta

from sqlalchemy import select

from .models import Base, Item, SessionLocal, User, engine
from .security import encrypt, hash_password

ITEMS = [
    ('Electronics', 'Black earbuds case', 'Found near the library entrance.', 'Library', 'dinosaur', '03001234501'),
    ('ID Cards', 'Blue student card', 'Card found on a bench.', 'Cafeteria', 'cracked', '03001234502'),
    ('Keys', 'Keys with red tag', 'Three keys on a ring.', 'Parking lot', 'opener', '03001234503'),
    ('Bags', 'Grey backpack', 'Backpack left in a classroom.', 'CS Block', 'lanyard', '03001234504'),
    ('Books', 'Calculus textbook', 'Textbook left on a desk.', 'Lab corridor', 'coffee', '03001234505'),
    ('Electronics', 'Laptop charger', 'Charger left plugged in.', 'Classroom 5', 'tape', '03001234506'),
    ('Clothing', 'Navy hoodie', 'Hoodie on the bleachers.', 'Sports ground', 'initials', '03001234507'),
    ('Other', 'Steel water bottle', 'Bottle left on a table.', 'Prayer hall', 'sticker', '03001234508'),
    ('Electronics', 'USB flash drive', 'Drive found in a lab PC.', 'Lab 3', 'keychain', '03001234509'),
    ('Other', 'Prescription glasses', 'Glasses in a black case.', 'Auditorium', 'green', '03001234510'),
]


def main():
    Base.metadata.create_all(engine)
    admin_password = os.environ.get('ADMIN_PASSWORD')
    if not admin_password:
        raise SystemExit('Set ADMIN_PASSWORD first')
    db = SessionLocal()
    if not db.execute(select(User).where(User.username == 'admin')).first():
        db.add(User(username='admin', email='admin@example.com',
                    password_hash=hash_password(admin_password), role='admin'))
    finder = db.execute(select(User).where(User.username == 'seed_finder')).scalar_one_or_none()
    if finder is None:
        finder = User(username='seed_finder', email='seed@example.com',
                      password_hash=hash_password(secrets.token_urlsafe(16)), role='user')
        db.add(finder)
        db.commit()
    if db.execute(select(Item)).first() is None:
        for n, (cat, title, desc, loc, secret, phone) in enumerate(ITEMS):
            db.add(Item(owner_id=finder.id, category=cat, title=title, description=desc,
                        location=loc, date_occurred=date.today() - timedelta(days=n),
                        secret_detail_encrypted=encrypt(secret),
                        contact_phone_encrypted=encrypt(phone)))
    db.commit()
    print('Seed done')


if __name__ == '__main__':
    main()
