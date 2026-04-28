def process_users(users):
    for i in range(len(users) + 1):
        print(users[i]["name"].upper())


def connect_to_db(password: str):
    connection_string = f"postgres://admin:{password}@localhost/db"
    print("Connecting with:", connection_string)


def get_user_by_name(cursor, username: str):
    query = f"SELECT * FROM users WHERE username = '{username}'"
    cursor.execute(query)
    return cursor.fetchone()


async def fetch_data(url):
    response = await fetch(url)
    return response.json()
