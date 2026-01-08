// Конфигурация
const API_URL = 'http://localhost:5000'; // Замените на ваш URL при деплое
const WEBCOIN_PRICE = 0.0023;
const CLICK_REWARD = 0.15;

// Состояние пользователя
let userState = {
    id: null,
    username: null,
    balance: 0,
    diamonds: 0,
    totalClicks: 0,
    dailyClicks: 0,
    gamesWon: 0,
    inventory: {},
    referralCode: null,
    isAuthenticated: false
};

// NFT данные
const WINTER_NFT_ITEMS = {
    "snowflake": {
        "name": "❄️ Снежинка",
        "price": 1500,
        "diamond_price": 100,
        "description": "Редкая зимняя снежинка",
        "rarity": "common",
        "type": "decoration"
    },
    "winter_hat": {
        "name": "🎩 Зимняя шляпа",
        "price": 3000,
        "diamond_price": 200,
        "description": "Теплая зимняя шапка",
        "rarity": "uncommon",
        "type": "wearable"
    },
    "ice_crystal": {
        "name": "✨ Ледяной кристалл",
        "price": 5000,
        "diamond_price": 350,
        "description": "Магический ледяной кристалл",
        "rarity": "rare",
        "type": "boost"
    },
    "snowman": {
        "name": "⛄ Снеговик",
        "price": 7500,
        "diamond_price": 500,
        "description": "Дружелюбный снеговик-компаньон",
        "rarity": "epic",
        "type": "companion"
    },
    "northern_lights": {
        "name": "🌌 Северное сияние",
        "price": 15000,
        "diamond_price": 1000,
        "description": "Завораживающее северное сияние",
        "rarity": "legendary",
        "type": "decoration"
    },
    "frost_dragon": {
        "name": "🐉 Ледяной Дракон",
        "price": 100000,
        "diamond_price": 7000,
        "description": "Могучий дракон вечной зимы",
        "rarity": "mythical",
        "type": "companion"
    },
    "gingerbread_house": {
        "name": "🏠 Пряничный домик",
        "price": 25000,
        "diamond_price": 1500,
        "description": "Вкусный пряничный домик",
        "rarity": "epic",
        "type": "decoration"
    },
    "winter_wolf": {
        "name": "🐺 Зимний Волк",
        "price": 40000,
        "diamond_price": 2500,
        "description": "Верный спутник в снегах",
        "rarity": "legendary",
        "type": "companion"
    },
    "christmas_star": {
        "name": "🌟 Рождественская звезда",
        "price": 60000,
        "diamond_price": 4000,
        "description": "Свет рождественской звезды",
        "rarity": "mythical",
        "type": "boost"
    }
};

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', function() {
    initTelegramWebApp();
    loadUserData();
    renderNFTShop();
    loadTopPlayers();
    setupEventListeners();

    // Обновляем статистику каждые 30 секунд
    setInterval(updateStats, 30000);
});

// Инициализация Telegram Web App
function initTelegramWebApp() {
    if (window.Telegram && Telegram.WebApp) {
        Telegram.WebApp.ready();
        Telegram.WebApp.expand();

        // Получаем данные пользователя из Telegram
        const tgUser = Telegram.WebApp.initDataUnsafe?.user;
        if (tgUser) {
            userState.id = tgUser.id;
            userState.username = tgUser.username || tgUser.first_name;
            userState.isAuthenticated = true;

            // Загружаем данные пользователя с сервера
            loadUserDataFromServer(tgUser.id);

            // Обновляем отображение
            updateUI();
        }
    } else {
        // Для тестирования без Telegram
        showNotification('Для полного функционала откройте через Telegram бота', 'info');
    }
}

// Загрузка данных пользователя
async function loadUserDataFromServer(userId) {
    try {
        const response = await fetch(`${API_URL}/api/user/${userId}`);
        if (response.ok) {
            const data = await response.json();
            Object.assign(userState, data);
            updateUI();
        } else {
            // Создаем нового пользователя
            await registerUser(userId, userState.username);
        }
    } catch (error) {
        console.error('Ошибка загрузки данных:', error);
        showNotification('Ошибка загрузки данных', 'error');
    }
}

// Регистрация пользователя
async function registerUser(userId, username) {
    try {
        const response = await fetch(`${API_URL}/api/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: userId, username: username })
        });

        if (response.ok) {
            const data = await response.json();
            Object.assign(userState, data.user);
            showNotification('Добро пожаловать в WebCoin!', 'success');
            updateUI();
        }
    } catch (error) {
        console.error('Ошибка регистрации:', error);
    }
}

// Обновление UI
function updateUI() {
    // Обновляем баланс
    document.getElementById('webcoin-balance').textContent = userState.balance.toFixed(2);
    document.getElementById('diamond-balance').textContent = userState.diamonds;
    document.getElementById('user-balance').textContent = userState.balance.toFixed(2) + ' WEB';
    document.getElementById('user-diamonds').textContent = userState.diamonds + ' 💎';

    // Обновляем статистику
    document.getElementById('daily-clicks').textContent = userState.dailyClicks;
    document.getElementById('total-clicks').textContent = userState.totalClicks;
    document.getElementById('user-total-clicks').textContent = userState.totalClicks;
    document.getElementById('user-games-won').textContent = userState.gamesWon;

    // Обновляем профиль
    if (userState.username) {
        document.getElementById('profile-username').textContent = userState.username;
    }
    if (userState.id) {
        document.getElementById('profile-id').textContent = userState.id;
    }
    if (userState.referralCode) {
        document.getElementById('referral-code').textContent = userState.referralCode;
    }

    // Обновляем инвентарь
    updateInventoryDisplay();
}

// Обработка клика
let clickCount = 0;
async function handleClick() {
    if (!userState.isAuthenticated) {
        showNotification('Авторизуйтесь через Telegram для кликов', 'warning');
        return;
    }

    const clickBtn = document.getElementById('click-btn');
    clickBtn.disabled = true;

    // Анимация
    clickBtn.style.transform = 'scale(0.95)';

    try {
        const response = await fetch(`${API_URL}/api/click`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: userState.id })
        });

        if (response.ok) {
            const data = await response.json();

            // Обновляем состояние
            userState.balance = data.balance;
            userState.totalClicks = data.total_clicks;
            userState.dailyClicks = data.daily_clicks;

            // Показываем награду
            showNotification(`+${CLICK_REWARD} WEBCOIN!`, 'success');

            // Бонус каждые 15 кликов
            clickCount++;
            if (clickCount % 15 === 0) {
                const bonus = Math.random() * 10 + 5;
                userState.balance += bonus;
                showNotification(`🎁 Бонус! +${bonus.toFixed(2)} WEBCOIN`, 'success');

                // Отправляем бонус на сервер
                await fetch(`${API_URL}/api/bonus`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        user_id: userState.id,
                        amount: bonus
                    })
                });
            }

            updateUI();
        }
    } catch (error) {
        console.error('Ошибка клика:', error);
        showNotification('Ошибка соединения', 'error');
    }

    // Возвращаем кнопку в исходное состояние
    setTimeout(() => {
        clickBtn.disabled = false;
        clickBtn.style.transform = 'scale(1)';
    }, 100);
}

// Рендер магазина NFT
function renderNFTShop() {
    const nftGrid = document.getElementById('nft-grid');
    nftGrid.innerHTML = '';

    Object.entries(WINTER_NFT_ITEMS).forEach(([id, item]) => {
        const canBuyWithCoin = userState.balance >= item.price;
        const canBuyWithDiamond = userState.diamonds >= item.diamond_price;

        const nftCard = document.createElement('div');
        nftCard.className = 'nft-card';
        nftCard.innerHTML = `
            <div class="nft-image">
                <i class="${getNFTIcon(id)}"></i>
            </div>
            <div class="nft-info">
                <div class="nft-header">
                    <div class="nft-name">${item.name}</div>
                    <div class="nft-rarity ${item.rarity}">${item.rarity.toUpperCase()}</div>
                </div>
                <p class="nft-description">${item.description}</p>
                <div class="nft-price">
                    <div class="price-item">
                        <span>WEBCOIN</span>
                        <span class="amount">${item.price}</span>
                    </div>
                    <div class="price-item">
                        <span>Алмазы</span>
                        <span class="amount">${item.diamond_price}</span>
                    </div>
                </div>
                <div class="nft-actions">
                    <button class="btn-buy" onclick="buyNFT('${id}', 'webcoin')"
                            ${!canBuyWithCoin ? 'disabled' : ''}>
                        <i class="fas fa-coins"></i> Купить за WEB
                    </button>
                    <button class="btn-buy" onclick="buyNFT('${id}', 'diamond')"
                            ${!canBuyWithDiamond ? 'disabled' : ''}>
                        <i class="fas fa-gem"></i> Купить за Алмазы
                    </button>
                </div>
            </div>
        `;

        nftGrid.appendChild(nftCard);
    });
}

// Покупка NFT
async function buyNFT(itemId, currency) {
    if (!userState.isAuthenticated) {
        showNotification('Авторизуйтесь для покупки', 'warning');
        return;
    }

    const item = WINTER_NFT_ITEMS[itemId];
    if (!item) {
        showNotification('NFT не найдено', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_URL}/api/buy`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: userState.id,
                item_id: itemId,
                currency: currency
            })
        });

        if (response.ok) {
            const data = await response.json();

            // Обновляем состояние
            if (currency === 'webcoin') {
                userState.balance = data.balance;
            } else {
                userState.diamonds = data.diamonds;
            }

            // Обновляем инвентарь
            if (!userState.inventory[itemId]) {
                userState.inventory[itemId] = 0;
            }
            userState.inventory[itemId]++;

            showNotification(`Куплено: ${item.name}!`, 'success');
            updateUI();
            renderNFTShop();
        } else {
            const error = await response.json();
            showNotification(error.error || 'Ошибка покупки', 'error');
        }
    } catch (error) {
        console.error('Ошибка покупки:', error);
        showNotification('Ошибка соединения', 'error');
    }
}

// Обновление отображения инвентаря
function updateInventoryDisplay() {
    const inventoryGrid = document.getElementById('inventory-grid');
    const fullInventory = document.getElementById('full-inventory');

    inventoryGrid.innerHTML = '';
    fullInventory.innerHTML = '';

    let totalItems = 0;

    Object.entries(userState.inventory || {}).forEach(([itemId, count]) => {
        const item = WINTER_NFT_ITEMS[itemId];
        if (item && count > 0) {
            totalItems += count;

            // Для основного отображения
            const inventoryItem = document.createElement('div');
            inventoryItem.className = 'inventory-item';
            inventoryItem.innerHTML = `
                <i class="${getNFTIcon(itemId)}"></i>
                <span>${item.name}</span>
                <span class="count">×${count}</span>
            `;
            inventoryGrid.appendChild(inventoryItem);

            // Для полного отображения
            const fullItem = document.createElement('div');
            fullItem.className = 'inventory-item';
            fullItem.innerHTML = `
                <i class="${getNFTIcon(itemId)}"></i>
                <span>${item.name}</span>
                <span>${item.description}</span>
                <span class="count">Количество: ${count}</span>
                <button onclick="sellNFT('${itemId}')" class="btn-upgrade">Продать за ${item.price * 0.7} WEB</button>
            `;
            fullInventory.appendChild(fullItem);
        }
    });

    if (totalItems === 0) {
        inventoryGrid.innerHTML = '<p style="color: #cbd5e0; text-align: center;">Инвентарь пуст</p>';
        fullInventory.innerHTML = '<p style="color: #cbd5e0; text-align: center;">Инвентарь пуст</p>';
    }

    document.getElementById('user-nft-count').textContent = totalItems;
}

// Продажа NFT
async function sellNFT(itemId) {
    if (!confirm('Вы уверены, что хотите продать этот NFT?')) {
        return;
    }

    try {
        const response = await fetch(`${API_URL}/api/sell`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: userState.id,
                item_id: itemId
            })
        });

        if (response.ok) {
            const data = await response.json();

            // Обновляем состояние
            userState.balance = data.balance;
            if (userState.inventory[itemId]) {
                userState.inventory[itemId]--;
                if (userState.inventory[itemId] <= 0) {
                    delete userState.inventory[itemId];
                }
            }

            showNotification('NFT продано успешно!', 'success');
            updateUI();
        }
    } catch (error) {
        console.error('Ошибка продажи:', error);
        showNotification('Ошибка соединения', 'error');
    }
}

// Загрузка топа игроков
async function loadTopPlayers() {
    try {
        const response = await fetch(`${API_URL}/api/top`);
        if (response.ok) {
            const players = await response.json();
            const topPlayersContainer = document.getElementById('top-players');
            topPlayersContainer.innerHTML = '';

            players.forEach((player, index) => {
                const rank = index + 1;
                const playerElement = document.createElement('div');
                playerElement.className = 'top-player';
                playerElement.innerHTML = `
                    <div class="player-rank rank-${rank}">${rank}</div>
                    <div class="player-info">
                        <div class="player-name">${player.username || `Игрок ${player.user_id}`}</div>
                        <div class="player-balance">${player.balance.toFixed(2)} WEB</div>
                    </div>
                `;
                topPlayersContainer.appendChild(playerElement);
            });
        }
    } catch (error) {
        console.error('Ошибка загрузки топа:', error);
    }
}

// Обновление статистики
async function updateStats() {
    try {
        const response = await fetch(`${API_URL}/api/stats`);
        if (response.ok) {
            const stats = await response.json();
            document.getElementById('total-users').textContent = stats.total_users.toLocaleString();
            document.getElementById('total-coins').textContent = stats.total_coins.toLocaleString();
        }
    } catch (error) {
        console.error('Ошибка обновления статистики:', error);
    }
}

// Начало игры
async function startGame(gameType) {
    if (!userState.isAuthenticated) {
        showNotification('Авторизуйтесь для игры', 'warning');
        return;
    }

    const gameCosts = {
        slots: { webcoin: 10, diamond: 5 },
        roulette: { webcoin: 5, diamond: 3 },
        lottery: { webcoin: 50, diamond: 0 },
        fight: { webcoin: 20, diamond: 10 }
    };

    const cost = gameCosts[gameType];
    if (!cost) {
        showNotification('Игра не найдена', 'error');
        return;
    }

    // Проверка баланса
    if (userState.balance < cost.webcoin) {
        showNotification('Недостаточно WEBCOIN', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_URL}/api/game`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: userState.id,
                game_type: gameType
            })
        });

        if (response.ok) {
            const result = await response.json();

            if (result.win) {
                userState.balance += result.win_amount;
                showNotification(`🎉 Вы выиграли ${result.win_amount} WEBCOIN!`, 'success');
            } else {
                showNotification('Попробуйте еще раз!', 'info');
            }

            userState.balance -= cost.webcoin;
            if (result.games_won) {
                userState.gamesWon = result.games_won;
            }

            updateUI();
        }
    } catch (error) {
        console.error('Ошибка игры:', error);
        showNotification('Ошибка соединения', 'error');
    }
}

// Перевод средств
async function processTransfer() {
    const type = document.getElementById('transfer-type').value;
    const receiverId = document.getElementById('receiver-id').value;
    const amount = document.getElementById('transfer-amount').value;

    if (!receiverId || !amount) {
        showNotification('Заполните все поля', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_URL}/api/transfer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                from_id: userState.id,
                to_id: parseInt(receiverId),
                type: type,
                amount: parseFloat(amount)
            })
        });

        if (response.ok) {
            const result = await response.json();
            showNotification('Перевод выполнен успешно!', 'success');
            closeModal('transfer-modal');

            // Обновляем баланс
            userState.balance = result.balance;
            updateUI();
        } else {
            const error = await response.json();
            showNotification(error.error || 'Ошибка перевода', 'error');
        }
    } catch (error) {
        console.error('Ошибка перевода:', error);
        showNotification('Ошибка соединения', 'error');
    }
}

// Утилиты
function getNFTIcon(itemId) {
    const icons = {
        snowflake: 'fas fa-snowflake',
        winter_hat: 'fas fa-hat-wizard',
        ice_crystal: 'fas fa-gem',
        snowman: 'fas fa-snowman',
        northern_lights: 'fas fa-rainbow',
        frost_dragon: 'fas fa-dragon',
        gingerbread_house: 'fas fa-home',
        winter_wolf: 'fas fa-paw',
        christmas_star: 'fas fa-star'
    };
    return icons[itemId] || 'fas fa-question';
}

function showNotification(message, type = 'info') {
    const container = document.getElementById('notification-container');
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.innerHTML = `
        <span>${message}</span>
        <button onclick="this.parentElement.remove()" style="background: none; border: none; color: white; cursor: pointer;">
            <i class="fas fa-times"></i>
        </button>
    `;

    container.appendChild(notification);

    // Автоматическое удаление через 5 секунд
    setTimeout(() => {
        if (notification.parentElement) {
            notification.remove();
        }
    }, 5000);
}

function scrollToSection(sectionId) {
    document.getElementById(sectionId).scrollIntoView({ behavior: 'smooth' });
}

function openTelegramBot() {
    const botUrl = 'https://t.me/your_bot_username'; // Замените на ваш бот
    window.open(botUrl, '_blank');
}

function showInventory() {
    document.getElementById('inventory-modal').style.display = 'flex';
}

function showTransfer() {
    document.getElementById('transfer-modal').style.display = 'flex';
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

function copyReferralCode() {
    const code = userState.referralCode;
    if (code) {
        navigator.clipboard.writeText(code);
        showNotification('Реферальный код скопирован!', 'success');
    }
}

// Загрузка пользовательских данных (для демо)
function loadUserData() {
    // Для демо - загружаем тестовые данные
    if (!userState.isAuthenticated) {
        userState = {
            id: 123456,
            username: 'DemoUser',
            balance: 1500.50,
            diamonds: 45,
            totalClicks: 1250,
            dailyClicks: 85,
            gamesWon: 12,
            inventory: {
                snowflake: 3,
                winter_hat: 1
            },
            referralCode: 'WEB1234567890',
            isAuthenticated: true
        };
        updateUI();
    }
}

// Настройка обработчиков событий
function setupEventListeners() {
    // Навигация
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
            this.classList.add('active');
        });
    });

    // Валютный селектор
    document.querySelectorAll('.currency-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.currency-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            // Здесь можно добавить логику переключения валюты
        });
    });

    // Обновления кликера
    document.querySelectorAll('.btn-upgrade').forEach(btn => {
        btn.addEventListener('click', function() {
            const cost = this.getAttribute('data-cost');
            const isDiamond = this.getAttribute('data-diamond') === 'true';

            if (isDiamond && userState.diamonds >= parseInt(cost)) {
                userState.diamonds -= parseInt(cost);
                showNotification('Улучшение куплено!', 'success');
            } else if (!isDiamond && userState.balance >= parseInt(cost)) {
                userState.balance -= parseInt(cost);
                showNotification('Улучшение куплено!', 'success');
            } else {
                showNotification('Недостаточно средств', 'error');
            }

            updateUI();
        });
    });
}