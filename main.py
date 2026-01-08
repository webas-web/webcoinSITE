from flask import Flask, request, jsonify
from flask_cors import CORS
import sqlite3
import json
import random
from datetime import datetime, timedelta
import asyncio
import aiosqlite

app = Flask(__name__)
CORS(app)

# Конфигурация
DATABASE = 'webcoin.db'
WEBCOIN_PRICE = 0.0023
CLICK_REWARD = 0.15


# Инициализация базы данных
def init_db():
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()

    # Таблица пользователей
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            user_id INTEGER PRIMARY KEY,
            username TEXT,
            balance REAL DEFAULT 0,
            diamonds INTEGER DEFAULT 0,
            total_clicks INTEGER DEFAULT 0,
            daily_clicks INTEGER DEFAULT 0,
            games_won INTEGER DEFAULT 0,
            total_profit REAL DEFAULT 0,
            last_click TEXT,
            inventory TEXT DEFAULT '{}',
            referral_code TEXT UNIQUE,
            referred_by INTEGER DEFAULT 0,
            registration_date TEXT,
            last_active TEXT
        )
    ''')

    # Таблица транзакций
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            type TEXT,
            amount REAL,
            diamond_amount INTEGER,
            price REAL,
            status TEXT,
            timestamp TEXT
        )
    ''')

    # Таблица переводов
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS transfers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            from_id INTEGER,
            to_id INTEGER,
            asset_type TEXT,
            amount REAL,
            item_id TEXT,
            timestamp TEXT
        )
    ''')

    conn.commit()
    conn.close()


# Получение соединения с базой данных
def get_db_connection():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


# API: Регистрация пользователя
@app.route('/api/register', methods=['POST'])
def register_user():
    data = request.json
    user_id = data.get('user_id')
    username = data.get('username')

    if not user_id:
        return jsonify({'error': 'User ID required'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    # Проверяем существование пользователя
    cursor.execute('SELECT * FROM users WHERE user_id = ?', (user_id,))
    existing_user = cursor.fetchone()

    if existing_user:
        conn.close()
        return jsonify({
            'success': True,
            'user': dict(existing_user)
        })

    # Создаем нового пользователя
    referral_code = f"WEB{user_id}{random.randint(1000, 9999)}"
    now = datetime.now().isoformat()

    cursor.execute('''
        INSERT INTO users (user_id, username, balance, diamonds, referral_code, registration_date, last_active)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ''', (user_id, username, 0, 0, referral_code, now, now))

    conn.commit()

    # Получаем созданного пользователя
    cursor.execute('SELECT * FROM users WHERE user_id = ?', (user_id,))
    user = dict(cursor.fetchone())

    conn.close()

    return jsonify({
        'success': True,
        'user': user
    })


# API: Получение данных пользователя
@app.route('/api/user/<int:user_id>', methods=['GET'])
def get_user(user_id):
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute('SELECT * FROM users WHERE user_id = ?', (user_id,))
    user = cursor.fetchone()

    conn.close()

    if user:
        return jsonify(dict(user))
    else:
        return jsonify({'error': 'User not found'}), 404


# API: Обработка клика
@app.route('/api/click', methods=['POST'])
def process_click():
    data = request.json
    user_id = data.get('user_id')

    if not user_id:
        return jsonify({'error': 'User ID required'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    # Получаем пользователя
    cursor.execute('SELECT * FROM users WHERE user_id = ?', (user_id,))
    user = cursor.fetchone()

    if not user:
        conn.close()
        return jsonify({'error': 'User not found'}), 404

    # Обновляем баланс и статистику
    current_time = datetime.now().isoformat()

    cursor.execute('''
        UPDATE users SET 
        balance = balance + ?,
        total_clicks = total_clicks + 1,
        daily_clicks = daily_clicks + 1,
        last_click = ?,
        last_active = ?
        WHERE user_id = ?
    ''', (CLICK_REWARD, current_time, current_time, user_id))

    # Добавляем транзакцию
    cursor.execute('''
        INSERT INTO transactions (user_id, type, amount, status, timestamp)
        VALUES (?, ?, ?, ?, ?)
    ''', (user_id, 'click_reward', CLICK_REWARD, 'completed', current_time))

    conn.commit()

    # Получаем обновленные данные
    cursor.execute('SELECT * FROM users WHERE user_id = ?', (user_id,))
    updated_user = dict(cursor.fetchone())

    conn.close()

    return jsonify({
        'success': True,
        'balance': updated_user['balance'],
        'total_clicks': updated_user['total_clicks'],
        'daily_clicks': updated_user['daily_clicks']
    })


# API: Бонус
@app.route('/api/bonus', methods=['POST'])
def process_bonus():
    data = request.json
    user_id = data.get('user_id')
    amount = data.get('amount', 0)

    if not user_id:
        return jsonify({'error': 'User ID required'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute('UPDATE users SET balance = balance + ? WHERE user_id = ?', (amount, user_id))

    # Добавляем транзакцию
    current_time = datetime.now().isoformat()
    cursor.execute('''
        INSERT INTO transactions (user_id, type, amount, status, timestamp)
        VALUES (?, ?, ?, ?, ?)
    ''', (user_id, 'bonus', amount, 'completed', current_time))

    conn.commit()
    conn.close()

    return jsonify({'success': True})


# API: Покупка NFT
@app.route('/api/buy', methods=['POST'])
def buy_nft():
    data = request.json
    user_id = data.get('user_id')
    item_id = data.get('item_id')
    currency = data.get('currency')  # 'webcoin' или 'diamond'

    if not all([user_id, item_id, currency]):
        return jsonify({'error': 'Missing parameters'}), 400

    # NFT данные (упрощенные)
    nft_items = {
        "snowflake": {"price": 1500, "diamond_price": 100},
        "winter_hat": {"price": 3000, "diamond_price": 200},
        "ice_crystal": {"price": 5000, "diamond_price": 350},
        "snowman": {"price": 7500, "diamond_price": 500},
        "northern_lights": {"price": 15000, "diamond_price": 1000},
        "frost_dragon": {"price": 100000, "diamond_price": 7000},
        "gingerbread_house": {"price": 25000, "diamond_price": 1500},
        "winter_wolf": {"price": 40000, "diamond_price": 2500},
        "christmas_star": {"price": 60000, "diamond_price": 4000}
    }

    if item_id not in nft_items:
        return jsonify({'error': 'Item not found'}), 404

    item = nft_items[item_id]

    conn = get_db_connection()
    cursor = conn.cursor()

    # Получаем пользователя
    cursor.execute('SELECT * FROM users WHERE user_id = ?', (user_id,))
    user = cursor.fetchone()

    if not user:
        conn.close()
        return jsonify({'error': 'User not found'}), 404

    user_dict = dict(user)

    # Проверяем баланс и списываем средства
    if currency == 'webcoin':
        if user_dict['balance'] < item['price']:
            conn.close()
            return jsonify({'error': 'Insufficient funds'}), 400

        new_balance = user_dict['balance'] - item['price']
        cursor.execute('UPDATE users SET balance = ? WHERE user_id = ?', (new_balance, user_id))
        price_paid = item['price']
        diamond_paid = 0

    elif currency == 'diamond':
        if user_dict['diamonds'] < item['diamond_price']:
            conn.close()
            return jsonify({'error': 'Insufficient diamonds'}), 400

        new_diamonds = user_dict['diamonds'] - item['diamond_price']
        cursor.execute('UPDATE users SET diamonds = ? WHERE user_id = ?', (new_diamonds, user_id))
        price_paid = 0
        diamond_paid = item['diamond_price']

    # Обновляем инвентарь
    inventory = json.loads(user_dict['inventory'] if user_dict['inventory'] else '{}')
    if item_id in inventory:
        inventory[item_id] += 1
    else:
        inventory[item_id] = 1

    cursor.execute('UPDATE users SET inventory = ? WHERE user_id = ?',
                   (json.dumps(inventory), user_id))

    # Добавляем транзакцию
    current_time = datetime.now().isoformat()
    cursor.execute('''
        INSERT INTO transactions (user_id, type, amount, diamond_amount, price, status, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ''', (user_id, 'nft_purchase', -price_paid, -diamond_paid,
          price_paid or diamond_paid, 'completed', current_time))

    conn.commit()

    # Получаем обновленные данные
    cursor.execute('SELECT * FROM users WHERE user_id = ?', (user_id,))
    updated_user = dict(cursor.fetchone())

    conn.close()

    return jsonify({
        'success': True,
        'balance': updated_user['balance'],
        'diamonds': updated_user['diamonds'],
        'inventory': json.loads(updated_user['inventory'])
    })


# API: Продажа NFT
@app.route('/api/sell', methods=['POST'])
def sell_nft():
    data = request.json
    user_id = data.get('user_id')
    item_id = data.get('item_id')

    if not all([user_id, item_id]):
        return jsonify({'error': 'Missing parameters'}), 400

    # Цены продажи (70% от покупной)
    nft_prices = {
        "snowflake": 1050,  # 70% от 1500
        "winter_hat": 2100,
        "ice_crystal": 3500,
        "snowman": 5250,
        "northern_lights": 10500,
        "frost_dragon": 70000,
        "gingerbread_house": 17500,
        "winter_wolf": 28000,
        "christmas_star": 42000
    }

    if item_id not in nft_prices:
        return jsonify({'error': 'Item not found'}), 404

    sell_price = nft_prices[item_id]

    conn = get_db_connection()
    cursor = conn.cursor()

    # Получаем пользователя и инвентарь
    cursor.execute('SELECT inventory FROM users WHERE user_id = ?', (user_id,))
    result = cursor.fetchone()

    if not result:
        conn.close()
        return jsonify({'error': 'User not found'}), 404

    inventory = json.loads(result[0] if result[0] else '{}')

    if item_id not in inventory or inventory[item_id] <= 0:
        conn.close()
        return jsonify({'error': 'Item not in inventory'}), 400

    # Уменьшаем количество и обновляем баланс
    inventory[item_id] -= 1
    if inventory[item_id] <= 0:
        del inventory[item_id]

    cursor.execute('UPDATE users SET balance = balance + ?, inventory = ? WHERE user_id = ?',
                   (sell_price, json.dumps(inventory) if inventory else '{}', user_id))

    # Добавляем транзакцию
    current_time = datetime.now().isoformat()
    cursor.execute('''
        INSERT INTO transactions (user_id, type, amount, status, timestamp)
        VALUES (?, ?, ?, ?, ?)
    ''', (user_id, 'nft_sale', sell_price, 'completed', current_time))

    conn.commit()

    # Получаем новый баланс
    cursor.execute('SELECT balance FROM users WHERE user_id = ?', (user_id,))
    new_balance = cursor.fetchone()[0]

    conn.close()

    return jsonify({
        'success': True,
        'balance': new_balance,
        'sold_price': sell_price
    })


# API: Игра
@app.route('/api/game', methods=['POST'])
def play_game():
    data = request.json
    user_id = data.get('user_id')
    game_type = data.get('game_type')

    if not all([user_id, game_type]):
        return jsonify({'error': 'Missing parameters'}), 400

    # Стоимость игр
    game_costs = {
        'slots': 10,
        'roulette': 5,
        'lottery': 50,
        'fight': 20
    }

    if game_type not in game_costs:
        return jsonify({'error': 'Invalid game type'}), 400

    cost = game_costs[game_type]

    conn = get_db_connection()
    cursor = conn.cursor()

    # Получаем пользователя
    cursor.execute('SELECT balance, games_won FROM users WHERE user_id = ?', (user_id,))
    result = cursor.fetchone()

    if not result:
        conn.close()
        return jsonify({'error': 'User not found'}), 404

    balance, games_won = result

    if balance < cost:
        conn.close()
        return jsonify({'error': 'Insufficient funds'}), 400

    # Логика игры
    win = False
    win_amount = 0

    if game_type == 'slots':
        # 30% шанс выигрыша
        if random.random() < 0.3:
            win = True
            win_amount = random.randint(cost * 2, cost * 5)  # Выигрыш в 2-5 раз больше
    elif game_type == 'roulette':
        # 50% шанс выигрыша
        if random.random() < 0.5:
            win = True
            win_amount = cost * 2  # Удвоение ставки
    elif game_type == 'lottery':
        # 10% шанс выигрыша
        if random.random() < 0.1:
            win = True
            win_amount = 1000  # Фиксированный приз
    elif game_type == 'fight':
        # 60% шанс выигрыша
        if random.random() < 0.6:
            win = True
            win_amount = cost * 1.5

    # Обновляем баланс и статистику
    new_balance = balance - cost + (win_amount if win else 0)
    new_games_won = games_won + (1 if win else 0)

    cursor.execute('UPDATE users SET balance = ?, games_won = ? WHERE user_id = ?',
                   (new_balance, new_games_won, user_id))

    # Добавляем транзакцию
    current_time = datetime.now().isoformat()
    cursor.execute('''
        INSERT INTO transactions (user_id, type, amount, status, timestamp)
        VALUES (?, ?, ?, ?, ?)
    ''', (user_id, f'game_{game_type}', -cost + (win_amount if win else 0),
          'win' if win else 'loss', current_time))

    conn.commit()
    conn.close()

    return jsonify({
        'success': True,
        'win': win,
        'win_amount': win_amount,
        'games_won': new_games_won
    })


# API: Перевод
@app.route('/api/transfer', methods=['POST'])
def transfer():
    data = request.json
    from_id = data.get('from_id')
    to_id = data.get('to_id')
    transfer_type = data.get('type')  # 'webcoin', 'diamond'
    amount = float(data.get('amount', 0))

    if not all([from_id, to_id, transfer_type, amount]):
        return jsonify({'error': 'Missing parameters'}), 400

    if amount <= 0:
        return jsonify({'error': 'Invalid amount'}), 400

    conn = get_db_connection()
    cursor = conn.cursor()

    # Проверяем отправителя
    cursor.execute('SELECT * FROM users WHERE user_id = ?', (from_id,))
    sender = cursor.fetchone()

    if not sender:
        conn.close()
        return jsonify({'error': 'Sender not found'}), 404

    sender_dict = dict(sender)

    # Проверяем получателя
    cursor.execute('SELECT * FROM users WHERE user_id = ?', (to_id,))
    receiver = cursor.fetchone()

    if not receiver:
        conn.close()
        return jsonify({'error': 'Receiver not found'}), 404

    # Проверяем баланс отправителя
    if transfer_type == 'webcoin':
        if sender_dict['balance'] < amount:
            conn.close()
            return jsonify({'error': 'Insufficient funds'}), 400

        # Выполняем перевод
        cursor.execute('UPDATE users SET balance = balance - ? WHERE user_id = ?', (amount, from_id))
        cursor.execute('UPDATE users SET balance = balance + ? WHERE user_id = ?', (amount, to_id))

    elif transfer_type == 'diamond':
        if sender_dict['diamonds'] < amount:
            conn.close()
            return jsonify({'error': 'Insufficient diamonds'}), 400

        cursor.execute('UPDATE users SET diamonds = diamonds - ? WHERE user_id = ?', (amount, from_id))
        cursor.execute('UPDATE users SET diamonds = diamonds + ? WHERE user_id = ?', (amount, to_id))

    # Записываем перевод
    current_time = datetime.now().isoformat()
    cursor.execute('''
        INSERT INTO transfers (from_id, to_id, asset_type, amount, timestamp)
        VALUES (?, ?, ?, ?, ?)
    ''', (from_id, to_id, transfer_type, amount, current_time))

    conn.commit()

    # Получаем новый баланс отправителя
    cursor.execute('SELECT balance, diamonds FROM users WHERE user_id = ?', (from_id,))
    updated = cursor.fetchone()

    conn.close()

    return jsonify({
        'success': True,
        'balance': updated[0],
        'diamonds': updated[1]
    })


# API: Топ игроков
@app.route('/api/top', methods=['GET'])
def get_top_players():
    limit = request.args.get('limit', 10, type=int)

    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute('''
        SELECT user_id, username, balance, diamonds 
        FROM users 
        ORDER BY balance DESC 
        LIMIT ?
    ''', (limit,))

    players = [dict(row) for row in cursor.fetchall()]
    conn.close()

    return jsonify(players)


# API: Статистика платформы
@app.route('/api/stats', methods=['GET'])
def get_stats():
    conn = get_db_connection()
    cursor = conn.cursor()

    # Общее количество пользователей
    cursor.execute('SELECT COUNT(*) FROM users')
    total_users = cursor.fetchone()[0]

    # Общее количество WEBCOIN
    cursor.execute('SELECT SUM(balance) FROM users')
    total_coins = cursor.fetchone()[0] or 0

    # Активные пользователи за последний день
    yesterday = (datetime.now() - timedelta(days=1)).isoformat()
    cursor.execute('SELECT COUNT(*) FROM users WHERE last_active > ?', (yesterday,))
    active_users = cursor.fetchone()[0]

    conn.close()

    return jsonify({
        'total_users': total_users,
        'total_coins': total_coins,
        'active_users': active_users
    })


# Главная страница
@app.route('/')
def index():
    return app.send_static_file('index.html')


# Запуск сервера
if __name__ == '__main__':
    init_db()
    app.run(debug=True, port=5000)