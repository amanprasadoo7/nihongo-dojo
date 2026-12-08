import asyncio
from app.config import settings
from app.db.database import init_db, seed_scenarios


async def main() -> None:
    await init_db()
    count = await seed_scenarios()
    print(f"Seeded {count} scenarios into {settings.database_path}")


if __name__ == "__main__":
    asyncio.run(main())
