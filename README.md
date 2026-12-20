<p align="center">
  <img src="docs/images/cover.jpg" alt="寿灯 · 祠堂十日 封面" width="100%" />
</p>

<h1 align="center">寿灯 · 祠堂十日 / Life Lamp</h1>

<p align="center">
  <b>一款中式民俗微恐题材的 3D 第一人称密室解谜游戏（WebGL / Three.js · 支持中文 / English 双语切换）</b><br/>
  <i>腊月廿一至除夕 · 沈家祠堂 · 一人一盏命灯，人在灯在</i><br/>
  <i>A 3D Chinese Folk-Horror Mystery Escape Room · AI Browser Game Jam 6 Edition (v3.0)</i>
</p>

<p align="center">
  <a href="https://bry-chen-05.github.io/shoudeng/"><strong>▶ 在线直接试玩（中文）</strong></a>
  &nbsp;·&nbsp;
  <a href="https://bry-chen-05.github.io/shoudeng/?lang=en"><strong>▶ Play Online (English)</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/Bry-chen-05/shoudeng/releases"><strong>⬇ 下载离线单文件版 / itch.io HTML5 包</strong></a>
</p>

---

## 游戏简介

腊月廿一，山坳里的沈家祠堂收了一名不记得来处的新徒弟「阿平」。
供桌上点着四盏沈家人的命灯——**一人一盏，人在灯在**。老祖父立下规矩：每天清早量灯芯、记名册，**子时以后绝不许待在前堂，也不许往后堂去**。

十天时间，每天一间密室。随着每一夜灯芯悄然长短变化，你在门缝、屏风与烛影背后窥见的，究竟是续寿的秘法，还是藏了十二年的家族秘密？

<p align="center">
  <img src="docs/images/front_hall.png" alt="前堂供桌与青铜古镜实机画面" width="85%" />
  <br/>
  <sub>实机画面：前堂供桌、莲座命灯、宣德铜炉与照不出人影的青铜八卦镜</sub>
</p>

---

## 核心特色

- **十日循环 × 十间中式密室**：从腊月廿一到除夕守岁，每日经历「晨量灯 → 昼解谜 → 傍晚复命 → 子时窥影」，场景光线、风雪天气与道具状态逐日推进。
- **Blender Python 烘焙 PBR 场景与器物**：莲座命灯、宣德三足香炉、编织蒲团、八卦青铜古镜、铜包角木箱、祠堂大门、牌位架与阁楼器物均通过 `blender/` 程序化建模 + Cycles 贴图烘焙导出为轻量 GLB 资产。
- **全剧情语音配音 & 十日声线病情递进**：
  - 使用本地 **Qwen3-TTS-1.7B (MLX)** 构建全剧中文配音，旁白采用平静克制的自然男声；
  - 外祖父台词随剧情推进与命灯灯芯缩短，按 **第 1～4 天（清瘦干哑）→ 第 5～7 天（卧病虚弱）→ 第 8～10 天（垂危嘶哑）** 三阶段自然递进演绎。
- **丝滑交互与低门槛防卡关**：
  - 支持每日清早自动存档（`localStorage`）与暂停菜单「重玩当天」；
  - 新对话触发即刻打断旧对话，不排队拖慢探索节奏；
  - 东厢外祖父提供三段式渐进解谜提示，全员可通关；集齐十天全部 45 条线索可解锁隐藏结局。
- **v3.0 竞赛旗舰升级（AI Browser Game Jam 6 · SHAPE UP 主题）**：
  - **智能语言识别 + 完整中英双语（中文 / English）**：首次打开自动按浏览器语言进入中文或英文版，标题页右上角与暂停菜单随时一键切换；完整覆盖 3D 悬停提示、10 天对话/旁白/CG 字幕、笔记本、全部 45 条线索、操作说明与所有谜题面板（保留电影级普通话原声配音）。
  - **沉浸视听与空间声场**：新增前堂/后堂烛火星尘微粒、八卦青铜镜幽雾微光、互动焦点平滑缩放、子时窥影低频心跳与呼吸暗角；升级**木板 / 青石 / 雪地 / 阁楼房梁**四材质感知脚步声，北斗连星与牌位滑移支持左右立体声像。
  - **数据可视化推理与三大新机关**：`量灯` 面板新增昨日差值与昨夜净减统计；`守祠名册` 与笔记本内嵌宣纸风格 **SVG 命灯消长走势图**；新增第 6 天「北斗七星连星阵」、第 7 天「井底碎纸拼图」、第 8 天「底部悬浮直视 3D 牌位重排」。
  - **线索联动「追问祖父」& 暂停菜单「章节快览」**：笔记本内本地零 Key 自由问答新增祖父戒心条与已获线索专属质询回应；暂停菜单内置章节快览，方便二周目与赛事评委直达核心关卡。
- **零依赖纯前端打包**：源码直接在浏览器运行，也可一键打包为单个离线 HTML 文件或 itch.io HTML5 嵌入包。

---

## 操作方式

| 按键 | 功能 |
| :--- | :--- |
| `W A S D` / 方向键 | 移动 |
| 鼠标（点击画面自动锁定） | 环顾四周 |
| `E` / 鼠标左键 | 互动 / 调查 |
| `Shift` | 快走 |
| `J` | 打开 / 关闭笔记本（线索与物品） |
| `空格` / `Esc` | 暂停菜单（音量调节、操作说明、重玩当天） |
| 长按 `Tab`（2 秒） | 跳过当前过场 / 对话 |

---

## 游玩与本地运行

### 方式一：浏览器在线玩（推荐）
直接打开 [GitHub Pages 在线版](https://bry-chen-05.github.io/shoudeng/)（推荐使用 Chrome / Edge / Safari 桌面端浏览器，佩戴耳机体验最佳）。

### 方式二：下载离线版
前往 [Releases 页面](https://github.com/Bry-chen-05/shoudeng/releases) 下载单文件版 `寿灯.html`（无需联网、双击浏览器即可游玩）或 Windows 安装版。

### 方式三：本地启动开发服务器
```bash
git clone https://github.com/Bry-chen-05/shoudeng.git
cd shoudeng
python3 -m http.server 8000
# 浏览器访问 http://127.0.0.1:8000/
```

### 重新打包单文件离线版
```bash
./build.sh
# 生成 dist/寿灯.html（完整内联全部代码、3D 模型与配音音频）
```

---

## 项目结构

```text
shoudeng/
├── index.html                 # 游戏入口页（也是 GitHub Pages 首页）
├── css/
│   └── style.css              # 中式宣纸 UI、标题动效与界面样式
├── js/
│   ├── main.js                # 渲染循环、HDR 后期管线、指针锁定与射线交互
│   ├── world.js               # 整座祠堂 3D 场景构建、光照池与子时影子戏
│   ├── story.js               # 剧情状态机、自动存档、谜题面板与结局逻辑
│   ├── days.js                # 十天完整流程、谜题配置与昼夜气氛演出
│   ├── cinema.js              # 开篇与结局过场 CG 演出
│   ├── audio.js               # Web Audio 脚步、风雪、环境音与语音播放控制
│   ├── textures.js            # 程序化书法牌匾、对联、名册与剪影贴图
│   ├── player.js              # 第一人称移动与碰撞检测
│   ├── ui.js                  # 字幕打断机制、提示、笔记本与面板控制
│   ├── i18n.js                # 完整中英双语本地化引擎与 AI 制作说明弹窗
│   ├── menu.js                # 暂停菜单、音量与 Tab 跳过
│   ├── assets.js              # 内联压缩的 PBR GLB 3D 资产包
│   └── voices.js              # 内联的全剧中文配音与背景音乐包
├── blender/                   # Blender Python 建模与 Cycles 烘焙脚本
├── assets/                    # 源 3D 模型 (.glb)、配音 (.m4a) 与台词表
├── tools/                     # 音频/模型嵌入脚本与本地 MLX TTS 配音管线
├── windows/                   # Windows Electron 桌面端打包配置
├── vendor/                    # Three.js r147（MIT）
├── docs/images/               # README 封面与实机截图
└── build.sh                   # 单文件离线 HTML 打包脚本
```

---

## 技术栈

- **3D 引擎**：Three.js (WebGL + EffectComposer / UnrealBloom / ACES Filmic 色调映射)
- **3D 资产**：Blender 5.x Python 脚本化建模 + Cycles PBR 烘焙（BaseColor / Roughness / Normal / AO）
- **配音与音效**：Apple Silicon MLX + Qwen3-TTS-1.7B + Web Audio API 程序化环境声
- **打包发布**：纯静态单文件 HTML + Electron (Windows)

---

## 开源协议

本项目代码部分采用 [MIT License](LICENSE) 开源；游戏剧本、美术资产与配音版权归作者 **Bry-chen-05** 所有，欢迎学习交流，商业使用请先联系作者。
