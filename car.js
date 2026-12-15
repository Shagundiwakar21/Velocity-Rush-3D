
import * as THREE from 'three';

// ==========================================
// 1. GAME SETTINGS
// ==========================================

const container = document.getElementById('gameContainer');

const speedDisplay = document.getElementById('speed');
const distanceDisplay = document.getElementById('distance');
const scoreDisplay = document.getElementById('score');

const speedBar = document.getElementById('speedBar');
const nitroBar = document.getElementById('nitroBar');
const nitroPercent = document.getElementById('nitroPercent');

const messageScreen = document.getElementById('messageScreen');
const messageTitle = document.getElementById('messageTitle');
const messageText = document.getElementById('messageText');
const startBtn = document.getElementById('startBtn');

const pauseBtn = document.getElementById('pauseBtn');
const restartBtn = document.getElementById('restartBtn');
const toast = document.getElementById('toast');

// ==========================================
// 2. GAME VARIABLES
// ==========================================

let scene, camera, renderer;
let playerCar;

let trafficCars = [];
let trees = [];
let roadLines = [];
let mountains = [];

let gameStarted = false;
let gameOver = false;
let paused = false;

let speed = 0;
let distance = 0;
let score = 0;
let nitro = 100;

let playerX = 0;

let steering = 0;
let accelerating = false;
let braking = false;
let reversing = false;
let nitroActive = false;

const maxSpeed = 240;
const acceleration = 100;
const brakePower = 180;
const reversePower = 55;
const steeringSpeed = 7;

const clock = new THREE.Clock();

// ==========================================
// 3. THREE.JS SCENE
// ==========================================

scene = new THREE.Scene();

scene.background = new THREE.Color(0x87ceeb);

scene.fog = new THREE.Fog(0x87ceeb, 45, 190);

camera = new THREE.PerspectiveCamera(
    65,
    window.innerWidth / window.innerHeight,
    0.1,
    500
);

camera.position.set(0, 7, 14);
camera.lookAt(0, 0, 0);

renderer = new THREE.WebGLRenderer({
    antialias: true
});

renderer.setSize(
    container.clientWidth,
    container.clientHeight
);

renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
);

renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

container.appendChild(renderer.domElement);

// ==========================================
// 4. LIGHTING
// ==========================================

const ambientLight = new THREE.HemisphereLight(
    0xffffff,
    0x536b3d,
    2
);

scene.add(ambientLight);

const sunlight = new THREE.DirectionalLight(
    0xffffff,
    2.5
);

sunlight.position.set(-20, 35, 20);
sunlight.castShadow = true;

sunlight.shadow.mapSize.width = 2048;
sunlight.shadow.mapSize.height = 2048;

scene.add(sunlight);

// ==========================================
// 5. MATERIALS
// ==========================================

const roadMaterial = new THREE.MeshStandardMaterial({
    color: 0x252932,
    roughness: 0.9
});

const grassMaterial = new THREE.MeshStandardMaterial({
    color: 0x287a35
});

const whiteMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff
});

const treeMaterial = new THREE.MeshStandardMaterial({
    color: 0x075c24
});

const trunkMaterial = new THREE.MeshStandardMaterial({
    color: 0x684020
});

const playerMaterial = new THREE.MeshStandardMaterial({
    color: 0xff2800,
    metalness: 0.65,
    roughness: 0.25
});

const blackMaterial = new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.5
});

const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x122c44,
    metalness: 0.5,
    roughness: 0.15
});

const lightMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 2
});

// ==========================================
// 6. ROAD
// ==========================================

const road = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.2, 220),
    roadMaterial
);

road.position.set(0, -0.12, -85);
road.receiveShadow = true;

scene.add(road);

// Grass on both sides

const leftGrass = new THREE.Mesh(
    new THREE.BoxGeometry(100, 0.2, 220),
    grassMaterial
);

leftGrass.position.set(-57, -0.25, -85);
scene.add(leftGrass);

const rightGrass = new THREE.Mesh(
    new THREE.BoxGeometry(100, 0.2, 220),
    grassMaterial
);

rightGrass.position.set(57, -0.25, -85);
scene.add(rightGrass);

// ==========================================
// 7. ROAD LANE LINES
// ==========================================

for (let z = 10; z > -200; z -= 12) {

    for (let x of [-2.3, 2.3]) {

        const line = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, 0.035, 5),
            whiteMaterial
        );

        line.position.set(x, 0.02, z);

        scene.add(line);
        roadLines.push(line);
    }
}

// Road side borders

for (let x of [-6.8, 6.8]) {

    const border = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.08, 220),
        whiteMaterial
    );

    border.position.set(x, 0, -85);

    scene.add(border);
}

// ==========================================
// 8. CREATE SPORTS CAR
// ==========================================

function createCar(color, isPlayer = false) {

    const car = new THREE.Group();

    const bodyMaterial = new THREE.MeshStandardMaterial({
        color: color,
        metalness: 0.7,
        roughness: 0.25
    });

    // Main body

    const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.55, 3.8),
        bodyMaterial
    );

    body.position.y = 0.65;
    body.castShadow = true;

    car.add(body);

    // Front hood

    const hood = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.2, 1.15),
        bodyMaterial
    );

    hood.position.set(0, 0.95, -1.15);
    car.add(hood);

    // Roof

    const roof = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.65, 1.65),
        bodyMaterial
    );

    roof.position.set(0, 1.2, 0.2);
    roof.castShadow = true;

    car.add(roof);

    // Windows

    const windowMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.5, 1.5),
        glassMaterial
    );

    windowMesh.position.set(0, 1.22, 0.2);

    car.add(windowMesh);

    // Front windshield effect

    const windshield = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 0.08, 0.08),
        blackMaterial
    );

    windshield.position.set(0, 1.45, -0.58);
    car.add(windshield);

    // Wheels

    const wheelGeometry = new THREE.CylinderGeometry(
        0.38, 0.38, 0.25, 24
    );

    const wheelPositions = [
        [-0.95, 0.42, -1.2],
        [0.95, 0.42, -1.2],
        [-0.95, 0.42, 1.2],
        [0.95, 0.42, 1.2]
    ];

    wheelPositions.forEach(position => {

        const wheel = new THREE.Mesh(
            wheelGeometry,
            blackMaterial
        );

        wheel.rotation.z = Math.PI / 2;

        wheel.position.set(
            position[0],
            position[1],
            position[2]
        );

        car.add(wheel);
    });

    // Headlights

    for (let x of [-0.58, 0.58]) {

        const headlight = new THREE.Mesh(
            new THREE.BoxGeometry(0.38, 0.12, 0.08),
            lightMaterial
        );

        headlight.position.set(x, 0.78, -1.94);
        car.add(headlight);
    }

    // Rear lights

    const redLightMaterial = new THREE.MeshStandardMaterial({
        color: 0xff0000,
        emissive: 0xff0000,
        emissiveIntensity: 1.5
    });

    for (let x of [-0.58, 0.58]) {

        const rearLight = new THREE.Mesh(
            new THREE.BoxGeometry(0.38, 0.12, 0.08),
            redLightMaterial
        );

        rearLight.position.set(x, 0.78, 1.94);
        car.add(rearLight);
    }

    // Position

    car.position.y = 0;
    car.rotation.y = Math.PI;

    if (isPlayer) {
        car.position.z = 5;
    }

    return car;
}

// Create player car

playerCar = createCar(0xff2800, true);

scene.add(playerCar);

// ==========================================
// 9. CREATE TREES
// ==========================================

function createTree(x, z) {

    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.25, 2, 8),
        trunkMaterial
    );

    trunk.position.y = 1;

    tree.add(trunk);

    for (let i = 0; i < 3; i++) {

        const leaves = new THREE.Mesh(
            new THREE.ConeGeometry(
                1.1 - i * 0.15,
                2,
                8
            ),
            treeMaterial
        );

        leaves.position.y = 2.2 + i * 0.8;

        leaves.castShadow = true;

        tree.add(leaves);
    }

    tree.position.set(x, 0, z);

    scene.add(tree);

    trees.push(tree);
}

// Create many trees

for (let z = 15; z > -200; z -= 12) {

    createTree(-10 - Math.random() * 3, z);
    createTree(10 + Math.random() * 3, z);
}

// ==========================================
// 10. MOUNTAINS
// ==========================================

const mountainMaterial = new THREE.MeshStandardMaterial({
    color: 0x667b91,
    roughness: 1
});

for (let i = 0; i < 18; i++) {

    const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(
            8 + Math.random() * 8,
            15 + Math.random() * 15,
            5
        ),
        mountainMaterial
    );

    const side = i % 2 === 0 ? -1 : 1;

    mountain.position.set(
        side * (30 + Math.random() * 35),
        5,
        -180 + Math.random() * 160
    );

    scene.add(mountain);
    mountains.push(mountain);
}

// ==========================================
// 11. TRAFFIC CARS
// ==========================================

function createTraffic() {

    const colors = [
        0x0066ff,
        0xffcc00,
        0xffffff,
        0x00aa55,
        0x9933ff,
        0xff6600
    ];

    const lane = [-4.5, -1.5, 1.5, 4.5];

    const enemy = createCar(
        colors[Math.floor(Math.random() * colors.length)]
    );

    enemy.position.set(
        lane[Math.floor(Math.random() * lane.length)],
        0,
        -100 - Math.random() * 40
    );

    enemy.userData.passed = false;

    scene.add(enemy);

    trafficCars.push(enemy);
}

// Initial traffic

for (let i = 0; i < 5; i++) {
    createTraffic();
}

// ==========================================
// 12. KEYBOARD CONTROLS
// ==========================================

const keys = {};

document.addEventListener('keydown', function(event) {

    keys[event.key.toLowerCase()] = true;

    if (
        ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ']
        .includes(event.key.toLowerCase())
    ) {
        event.preventDefault();
    }

    if (event.key.toLowerCase() === 'p') {
        togglePause();
    }

    if (event.key.toLowerCase() === 'r') {
        restartGame();
    }
});

document.addEventListener('keyup', function(event) {
    keys[event.key.toLowerCase()] = false;
});

function readControls() {

    steering = 0;

    if (keys['arrowleft'] || keys['a']) {
        steering = -1;
    }

    if (keys['arrowright'] || keys['d']) {
        steering = 1;
    }

    accelerating = keys['arrowup'] || keys['w'];

    reversing = keys['arrowdown'] || keys['s'];

    braking = keys[' '];

    nitroActive = keys['shift'] && nitro > 0;
}

// ==========================================
// 13. UPDATE PLAYER
// ==========================================

function updatePlayer(delta) {

    readControls();

    if (accelerating) {
        speed += acceleration * delta;
    } else if (reversing) {
        speed -= reversePower * delta;
    } else {
        speed -= 25 * delta;
    }

    if (braking) {
        speed -= brakePower * delta;
    }

    if (nitroActive && speed > 0) {
        speed += 130 * delta;
        nitro -= 35 * delta;
    } else {
        nitro += 8 * delta;
    }

    speed = THREE.MathUtils.clamp(
        speed,
        -40,
        nitroActive ? maxSpeed + 45 : maxSpeed
    );

    nitro = THREE.MathUtils.clamp(nitro, 0, 100);

    // Steering

    playerX += steering * steeringSpeed * delta *
        (0.5 + Math.max(speed, 0) / maxSpeed);

    playerX = THREE.MathUtils.clamp(playerX, -5.2, 5.2);

    playerCar.position.x = THREE.MathUtils.lerp(
        playerCar.position.x,
        playerX,
        0.15
    );

    // Car turning animation

    playerCar.rotation.z = THREE.MathUtils.lerp(
        playerCar.rotation.z,
        -steering * 0.12,
        0.12
    );

    // Camera follow

    camera.position.x = THREE.MathUtils.lerp(
        camera.position.x,
        playerCar.position.x * 0.35,
        0.04
    );
}

// ==========================================
// 14. UPDATE ROAD AND ENVIRONMENT
// ==========================================

function updateEnvironment(delta) {

    const movement = speed * delta * 0.12;

    roadLines.forEach(line => {

        line.position.z += movement;

        if (line.position.z > 15) {
            line.position.z -= 216;
        }
    });

    trees.forEach(tree => {

        tree.position.z += movement;

        if (tree.position.z > 20) {
            tree.position.z = -200;
        }
    });

    // Camera shake at high speed

    if (speed > 150) {
        camera.position.y = 7 + Math.sin(performance.now() * 0.015) * 0.04;
    } else {
        camera.position.y = THREE.MathUtils.lerp(
            camera.position.y,
            7,
            0.05
        );
    }
}

// ==========================================
// 15. TRAFFIC MOVEMENT
// ==========================================

let trafficTimer = 0;

function updateTraffic(delta) {

    trafficTimer += delta;

    if (trafficTimer > 2.2 && trafficCars.length < 10) {

        createTraffic();
        trafficTimer = 0;
    }

    trafficCars.forEach((enemy, index) => {

        enemy.position.z +=
            (12 + Math.max(speed, 0) * 0.12) * delta;

        // Passed traffic car

        if (
            enemy.position.z > playerCar.position.z + 3 &&
            !enemy.userData.passed
        ) {
            enemy.userData.passed = true;
            score += 10;
        }

        // Remove old traffic

        if (enemy.position.z > 25) {

            scene.remove(enemy);
            trafficCars.splice(index, 1);
        }
    });
}

// ==========================================
// 16. COLLISION DETECTION
// ==========================================

function checkCollision() {

    for (const enemy of trafficCars) {

        const distanceZ = Math.abs(
            playerCar.position.z - enemy.position.z
        );

        const distanceX = Math.abs(
            playerCar.position.x - enemy.position.x
        );

        if (distanceZ < 2.7 && distanceX < 1.55) {

            endGame();
            return;
        }
    }
}

// ==========================================
// 17. UPDATE HUD
// ==========================================

function updateHUD(delta) {

    const displaySpeed = Math.round(Math.abs(speed));

    speedDisplay.textContent = displaySpeed;

    distance += Math.max(speed, 0) * delta * 0.015;

    distanceDisplay.textContent =
        distance.toFixed(1) + ' km';

    scoreDisplay.textContent = score;

    speedBar.style.width =
        Math.min(displaySpeed / maxSpeed * 100, 100) + '%';

    nitroBar.style.width = nitro + '%';

    nitroPercent.textContent =
        Math.round(nitro) + '%';
}

// ==========================================
// 18. GAME START
// ==========================================

function startGame() {

    if (gameOver) {
        restartGame();
        return;
    }

    gameStarted = true;
    paused = false;

    messageScreen.style.display = 'none';

    pauseBtn.textContent = 'PAUSE';

    clock.getDelta();
}

// ==========================================
// 19. PAUSE GAME
// ==========================================

function togglePause() {

    if (!gameStarted || gameOver) return;

    paused = !paused;

    if (paused) {

        messageTitle.textContent = 'GAME PAUSED';
        messageText.textContent = 'Press RESUME to continue racing.';
        startBtn.textContent = 'RESUME';

        messageScreen.style.display = 'flex';
        pauseBtn.textContent = 'RESUME';

    } else {

        messageScreen.style.display = 'none';
        pauseBtn.textContent = 'PAUSE';

        clock.getDelta();
    }
}

// ==========================================
// 20. GAME OVER
// ==========================================

function endGame() {

    gameOver = true;
    gameStarted = false;

    messageTitle.textContent = 'GAME OVER';

    messageText.textContent =
        'Your Score: ' + score +
        ' | Distance: ' + distance.toFixed(1) + ' km';

    startBtn.textContent = 'PLAY AGAIN';

    messageScreen.style.display = 'flex';

    pauseBtn.textContent = 'PAUSE';
}

// ==========================================
// 21. RESTART GAME
// ==========================================

function restartGame() {

    trafficCars.forEach(enemy => {
        scene.remove(enemy);
    });

    trafficCars = [];

    speed = 0;
    distance = 0;
    score = 0;
    nitro = 100;

    playerX = 0;

    playerCar.position.set(0, 0, 5);
    playerCar.rotation.set(0, Math.PI, 0);

    camera.position.set(0, 7, 14);
    camera.lookAt(0, 0, 0);

    trafficTimer = 0;

    // Reset road markings

    let index = 0;

    for (let z = 10; z > -200; z -= 12) {

        for (let x of [-2.3, 2.3]) {

            roadLines[index].position.set(x, 0.02, z);
            index++;
        }
    }

    // Reset trees

    trees.forEach((tree, i) => {

        const row = Math.floor(i / 2);
        const side = i % 2 === 0 ? -1 : 1;

        tree.position.set(
            side * (10 + Math.random() * 3),
            0,
            15 - row * 12
        );
    });

    for (let i = 0; i < 5; i++) {
        createTraffic();
    }

    Object.keys(keys).forEach(key => {
        keys[key] = false;
    });

    gameOver = false;
    paused = false;
    gameStarted = true;

    messageScreen.style.display = 'none';

    pauseBtn.textContent = 'PAUSE';

    clock.getDelta();

    updateHUD(0);
}

// ==========================================
// 22. BUTTON EVENTS
// ==========================================

startBtn.addEventListener('click', function() {

    if (paused) {
        togglePause();
    } else {
        startGame();
    }
});

pauseBtn.addEventListener('click', function() {
    togglePause();
});

restartBtn.addEventListener('click', function() {
    restartGame();
});

// ==========================================
// 23. TOAST MESSAGE
// ==========================================

function showToast(message) {

    if (!toast) return;

    toast.textContent = message;
    toast.style.opacity = '1';

    setTimeout(() => {
        toast.style.opacity = '0';
    }, 1500);
}

// ==========================================
// 24. GAME LOOP
// ==========================================

function animate() {

    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);

    if (gameStarted && !paused && !gameOver) {

        updatePlayer(delta);

        updateEnvironment(delta);

        updateTraffic(delta);

        checkCollision();

        updateHUD(delta);
    }

    renderer.render(scene, camera);
}

// ==========================================
// 25. WINDOW RESIZE
// ==========================================

window.addEventListener('resize', function() {

    camera.aspect =
        container.clientWidth / container.clientHeight;

    camera.updateProjectionMatrix();

    renderer.setSize(
        container.clientWidth,
        container.clientHeight
    );
});

// ==========================================
// 26. INITIALIZE GAME
// ==========================================

updateHUD(0);

animate();

showToast('WELCOME TO VELOCITY RUSH!');
