const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static('.')); // Раздача index.html

// --- НАСТРОЙКИ SUPABASE ---
const SUPABASE_URL = 'https://kvaahlhdsabvqaizqrrb.supabase.co';

// В SUPABASE_KEY вставь ключ service_role (тот самый длинный, начинающийся на eyJ...)
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2YWFobGhkc2FidnFhaXpxcnJiIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3Njc1Njg4NiwiZXhwIjoyMDkyMzMyODg2fQ.Npeo_550enBl46YZ-TlojPTfMYryLrxV3ssm_CiXd9k';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// А здесь ОСТАВЬ свой секрет для JWT, который ты придумал ранее
const SECRET_KEY = 'super_secret_wash_key';

// --- ФУНКЦИИ-ПОМОЩНИКИ ДЛЯ РАБОТЫ С ОБЛАКОМ ---

// Чтение всей базы из Supabase
async function readDB() {
    const { data, error } = await supabase
        .from('app_data')
        .select('content')
        .eq('id', 'main_db')
        .single();
    
    if (error || !data) {
        // Если данных нет, создаем начальную структуру
        const initial = {
            users: [
                { id: 1, role: 'boss', username: 'artur5648', password: bcrypt.hashSync('arturPass', 10) },
                { id: 2, role: 'operator', username: 'wash0043', password: bcrypt.hashSync('operPass', 10) }
            ],
            days: [],
            transactions: [],
            logs: []
        };
        await writeDB(initial);
        return initial;
    }
    return data.content;
}

// Запись всей базы в Supabase
async function writeDB(content) {
    await supabase
        .from('app_data')
        .upsert({ id: 'main_db', content: content });
}

// --- MIDDLEWARE ---
const authenticateToken = (req, res, next) => {
    const token = req.headers['authorization']?.split(' ')[1];
    if (!token) return res.sendStatus(401);
    jwt.verify(token, SECRET_KEY, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

const writeLog = async (user, action, type) => {
    const db = await readDB();
    db.logs.push({ user, action, type, time: new Date().toISOString() });
    await writeDB(db);
};

// --- API ЭНДПОИНТЫ ---

// 1. Вход
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    const db = await readDB();
    const user = db.users.find(u => u.username === username);

    if (!user || !bcrypt.compareSync(password, user.password)) {
        return res.status(401).json({ error: 'Неверный логин или пароль' });
    }

    const token = jwt.sign({ username: user.username, role: user.role }, SECRET_KEY);
    await writeLog(user.username, 'Вход в систему', 'auth');
    res.json({ token, role: user.role, username: user.username });
});

// 2. Список дней
app.get('/api/days', authenticateToken, async (req, res) => {
    const db = await readDB();
    res.json(db.days.slice().reverse()); 
});

// 3. Открыть новый день
app.post('/api/days', authenticateToken, async (req, res) => {
    const db = await readDB();
    const newDay = {
        id: Date.now(),
        date: new Date().toISOString().split('T')[0],
        status: 'active'
    };
    db.days.push(newDay);
    await writeDB(db);
    await writeLog(req.user.username, `Открыта смена ${newDay.date}`, 'system');
    res.json(newDay);
});

// 4. Добавить транзакцию
app.post('/api/transactions', authenticateToken, async (req, res) => {
    const { day_id, amount, type } = req.body;
    const db = await readDB();
    const transaction = {
        id: Date.now(),
        day_id,
        amount: Number(amount),
        author: req.user.username,
        type,
        time: new Date().toISOString()
    };
    db.transactions.push(transaction);
    await writeDB(db);
    await writeLog(req.user.username, `Касса: ${type} на ${amount}₸`, 'cash');
    res.json({ success: true });
});

// 5. Расчет баланса
app.get('/api/balance/:day_id', authenticateToken, async (req, res) => {
    const db = await readDB();
    const total = db.transactions
        .filter(t => t.day_id == req.params.day_id)
        .reduce((sum, t) => sum + t.amount, 0);
    res.json({ total });
});


app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    const db = await readDB();
    
    console.log("Попытка входа для:", username);
    console.log("Всего пользователей в базе:", db.users.length); // ЭТО ВАЖНО!

    const user = db.users.find(u => u.username === username);
    // ... остальной код
});

// Настройка порта для хостинга (Render/Railway)
const PORT = process.env.PORT || 3005;
app.listen(PORT, () => console.log(`СЕРВЕР ЗАПУЩЕН НА ПОРТУ: ${PORT}`));