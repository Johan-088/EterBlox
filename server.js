const express = require("express");
const https = require("https");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();

const PORT = 8080;
const ROOT = __dirname;

const USERS_FILE = path.join(ROOT, "users.json");
const ASSETS_DIR = path.join(ROOT, "assets");

const CERT_FILE = path.join(ROOT, "localhost+1.pem");
const KEY_FILE = path.join(ROOT, "localhost+1-key.pem");

const VALID_AVATARS = [
    "roblox-bacon-hair.glb",
    "Roblox-bacon-hair-girl.glb",
    "roblox.noob.glb"
];

const sessions = new Map();

app.use(express.json());

app.use(express.static(ROOT));

app.use("/assets", express.static(ASSETS_DIR));


// =========================
// USERS
// =========================

function createUsersFile() {
    if (!fs.existsSync(USERS_FILE)) {
        fs.writeFileSync(
            USERS_FILE,
            "[]",
            "utf8"
        );
    }
}

function getUsers() {
    createUsersFile();

    try {
        const data = fs.readFileSync(
            USERS_FILE,
            "utf8"
        );

        if (!data.trim()) {
            return [];
        }

        const users = JSON.parse(data);

        return Array.isArray(users)
            ? users
            : [];

    } catch (error) {
        console.log(
            "users.json error:",
            error.message
        );

        return [];
    }
}

function saveUsers(users) {
    fs.writeFileSync(
        USERS_FILE,
        JSON.stringify(users, null, 2),
        "utf8"
    );
}


// =========================
// PASSWORD
// =========================

function hashPassword(password) {
    return crypto
        .createHash("sha256")
        .update(password)
        .digest("hex");
}


// =========================
// SESSION
// =========================

function createToken() {
    return crypto
        .randomBytes(32)
        .toString("hex");
}

function getToken(req) {
    return req.headers["x-session-token"];
}

function getCurrentUser(req) {
    const token = getToken(req);

    if (!token) {
        return null;
    }

    const username = sessions.get(token);

    if (!username) {
        return null;
    }

    const users = getUsers();

    return users.find(
        user =>
            user.username.toLowerCase() ===
            username.toLowerCase()
    ) || null;
}


// =========================
// PUBLIC USER
// =========================

function publicUser(user) {
    return {
        username: user.username,

        avatar:
            user.avatar ||
            "roblox.noob.glb",

        robux:
            typeof user.robux === "number"
                ? user.robux
                : 500,

        tickets:
            typeof user.tickets === "number"
                ? user.tickets
                : 50,

        friends:
            Array.isArray(user.friends)
                ? user.friends
                : []
    };
}


// =========================
// HOME
// =========================

app.get("/", (req, res) => {
    res.sendFile(
        path.join(ROOT, "index.html")
    );
});


// =========================
// SIGN UP
// =========================

app.post("/api/signup", (req, res) => {

    try {

        const username =
            String(req.body.username || "").trim();

        const password =
            String(req.body.password || "");

        let avatar =
            String(req.body.avatar || "roblox.noob.glb");


        if (username.length < 3) {
            return res.json({
                ok: false,
                error: "اسم المستخدم يجب أن يكون 3 أحرف على الأقل."
            });
        }


        if (username.length > 20) {
            return res.json({
                ok: false,
                error: "اسم المستخدم طويل جدًا."
            });
        }


        if (password.length < 4) {
            return res.json({
                ok: false,
                error: "كلمة المرور يجب أن تكون 4 أحرف على الأقل."
            });
        }


        if (!VALID_AVATARS.includes(avatar)) {
            avatar = "roblox.noob.glb";
        }


        const users = getUsers();


        const exists = users.some(
            user =>
                user.username.toLowerCase() ===
                username.toLowerCase()
        );


        if (exists) {
            return res.json({
                ok: false,
                error: "اسم المستخدم موجود بالفعل."
            });
        }


        const user = {
            username: username,

            password: hashPassword(password),

            avatar: avatar,

            robux: 500,

            tickets: 50,

            friends: [],

            createdAt:
                new Date().toISOString()
        };


        users.push(user);

        saveUsers(users);


        const token = createToken();

        sessions.set(
            token,
            username
        );


        console.log(
            "SIGN UP:",
            username,
            avatar
        );


        return res.json({
            ok: true,
            token: token,
            user: publicUser(user)
        });

    } catch (error) {

        console.error(
            "SIGNUP ERROR:",
            error
        );

        return res.status(500).json({
            ok: false,
            error: "حدث خطأ أثناء إنشاء الحساب."
        });
    }
});


// =========================
// LOGIN
// =========================

app.post("/api/login", (req, res) => {

    try {

        const username =
            String(req.body.username || "").trim();

        const password =
            String(req.body.password || "");


        if (!username || !password) {
            return res.json({
                ok: false,
                error: "اكتب اسم المستخدم وكلمة المرور."
            });
        }


        const users = getUsers();


        const user = users.find(
            u =>
                u.username.toLowerCase() ===
                username.toLowerCase()
        );


        if (!user) {
            return res.json({
                ok: false,
                error: "اسم المستخدم غير موجود."
            });
        }


        const passwordHash =
            hashPassword(password);


        if (user.password !== passwordHash) {
            return res.json({
                ok: false,
                error: "كلمة المرور غير صحيحة."
            });
        }


        if (!VALID_AVATARS.includes(user.avatar)) {
            user.avatar = "roblox.noob.glb";
            saveUsers(users);
        }


        const token = createToken();

        sessions.set(
            token,
            user.username
        );


        console.log(
            "LOGIN:",
            user.username
        );


        return res.json({
            ok: true,
            token: token,
            user: publicUser(user)
        });

    } catch (error) {

        console.error(
            "LOGIN ERROR:",
            error
        );

        return res.status(500).json({
            ok: false,
            error: "حدث خطأ أثناء تسجيل الدخول."
        });
    }
});


// =========================
// CURRENT USER
// =========================

app.get("/api/me", (req, res) => {

    const user = getCurrentUser(req);

    if (!user) {
        return res.json({
            ok: false,
            error: "غير مسجل الدخول."
        });
    }

    res.json({
        ok: true,
        user: publicUser(user)
    });
});


// =========================
// CHANGE AVATAR
// =========================

app.post("/api/avatar", (req, res) => {

    try {

        const currentUser =
            getCurrentUser(req);


        if (!currentUser) {
            return res.status(401).json({
                ok: false,
                error: "يجب تسجيل الدخول أولًا."
            });
        }


        const avatar =
            String(req.body.avatar || "");


        if (!VALID_AVATARS.includes(avatar)) {
            return res.json({
                ok: false,
                error: "الشخصية غير موجودة."
            });
        }


        const users = getUsers();


        const index = users.findIndex(
            user =>
                user.username.toLowerCase() ===
                currentUser.username.toLowerCase()
        );


        if (index === -1) {
            return res.json({
                ok: false,
                error: "المستخدم غير موجود."
            });
        }


        users[index].avatar = avatar;

        saveUsers(users);


        console.log(
            "AVATAR:",
            currentUser.username,
            "->",
            avatar
        );


        res.json({
            ok: true,
            avatar: avatar
        });

    } catch (error) {

        console.error(
            "AVATAR ERROR:",
            error
        );

        res.status(500).json({
            ok: false,
            error: "حدث خطأ أثناء تغيير الشخصية."
        });
    }
});


// =========================
// ADD FRIEND
// =========================

app.post("/api/friends/add", (req, res) => {

    try {

        const currentUser =
            getCurrentUser(req);


        if (!currentUser) {
            return res.status(401).json({
                ok: false,
                error: "يجب تسجيل الدخول."
            });
        }


        const friendUsername =
            String(req.body.username || "").trim();


        if (!friendUsername) {
            return res.json({
                ok: false,
                error: "اكتب اسم اللاعب."
            });
        }


        const users = getUsers();


        const friend = users.find(
            user =>
                user.username.toLowerCase() ===
                friendUsername.toLowerCase()
        );


        if (!friend) {
            return res.json({
                ok: false,
                error: "اللاعب غير موجود."
            });
        }


        if (
            friend.username.toLowerCase() ===
            currentUser.username.toLowerCase()
        ) {
            return res.json({
                ok: false,
                error: "لا يمكنك إضافة نفسك."
            });
        }


        const userIndex = users.findIndex(
            user =>
                user.username.toLowerCase() ===
                currentUser.username.toLowerCase()
        );


        if (!Array.isArray(users[userIndex].friends)) {
            users[userIndex].friends = [];
        }


        const alreadyExists =
            users[userIndex].friends.some(
                name =>
                    name.toLowerCase() ===
                    friend.username.toLowerCase()
            );


        if (alreadyExists) {
            return res.json({
                ok: false,
                error: "هذا اللاعب موجود بالفعل."
            });
        }


        users[userIndex].friends.push(
            friend.username
        );


        saveUsers(users);


        res.json({
            ok: true
        });

    } catch (error) {

        console.error(
            "ADD FRIEND ERROR:",
            error
        );

        res.status(500).json({
            ok: false,
            error: "حدث خطأ أثناء إضافة الصديق."
        });
    }
});


// =========================
// FRIENDS
// =========================

app.get("/api/friends", (req, res) => {

    try {

        const currentUser =
            getCurrentUser(req);


        if (!currentUser) {
            return res.status(401).json({
                ok: false,
                error: "يجب تسجيل الدخول."
            });
        }


        const users = getUsers();


        const names =
            Array.isArray(currentUser.friends)
                ? currentUser.friends
                : [];


        const friends = names
            .map(name => {

                const user = users.find(
                    u =>
                        u.username.toLowerCase() ===
                        name.toLowerCase()
                );


                if (!user) {
                    return null;
                }


                return {
                    username: user.username,

                    avatar:
                        user.avatar ||
                        "roblox.noob.glb"
                };

            })
            .filter(Boolean);


        res.json({
            ok: true,
            friends: friends
        });

    } catch (error) {

        console.error(
            "FRIENDS ERROR:",
            error
        );

        res.status(500).json({
            ok: false,
            error: "حدث خطأ."
        });
    }
});


// =========================
// LOGOUT
// =========================

app.post("/api/logout", (req, res) => {

    const token = getToken(req);

    if (token) {
        sessions.delete(token);
    }

    res.json({
        ok: true
    });
});


// =========================
// CHECK AVATARS
// =========================

app.get("/api/avatars", (req, res) => {

    const avatars = VALID_AVATARS.map(
        file => ({
            file: file,

            exists: fs.existsSync(
                path.join(
                    ASSETS_DIR,
                    file
                )
            )
        })
    );


    res.json({
        ok: true,
        avatars: avatars
    });
});


// =========================
// API 404
// =========================

app.use("/api", (req, res) => {

    res.status(404).json({
        ok: false,
        error: "API route not found."
    });

});


// =========================
// START
// =========================

function startServer() {

    if (!fs.existsSync(CERT_FILE)) {

        console.error(
            "❌ لم يتم العثور على:",
            CERT_FILE
        );

        return;
    }


    if (!fs.existsSync(KEY_FILE)) {

        console.error(
            "❌ لم يتم العثور على:",
            KEY_FILE
        );

        return;
    }


    const options = {

        key: fs.readFileSync(
            KEY_FILE
        ),

        cert: fs.readFileSync(
            CERT_FILE
        )
    };


    https
        .createServer(
            options,
            app
        )
        .listen(
            PORT,
            "0.0.0.0",
            () => {

                console.log("");
                console.log(
                    "================================"
                );
                console.log(
                    "       EterBLox ONLINE"
                );
                console.log(
                    "================================"
                );
                console.log(
                    "https://localhost:" + PORT
                );
                console.log(
                    "================================"
                );
                console.log("");

            }
        );
}


createUsersFile();

startServer();