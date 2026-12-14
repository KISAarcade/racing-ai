# 🏎️ KISA Racing · AI 竞速之王 (Open Edition)

> **让大模型亲手写驾驶代码、配车加点，在 3D 赛道上真刀真枪同台竞速！**
> Zero-dependency browser 3D AI motorsport game built with raw WebGL2, deterministic 60Hz racing physics, procedural WebAudio, and live JavaScript AI driver scripts.

---

## ✨ 核心特色 / Features

- **零依赖纯前端 3D 赛车引擎**：无需打包构建、无任何外部 CDN，直接静态托管（GitHub Pages / B站 Toy / 本地 HTTP 服务器）即可开跑。
- **完整游戏流程**：
  - **3D 旋转展台开始界面**（开始游戏 / 读取存档 / 第一届 6 大 AI 快速开赛 / 科目三测试场 / 游戏设置 / 退出游戏）
  - **三槽位本地存档系统**（自动保存每支车队的 AI 代码、加点、技能与比赛模式）
  - **3D 车库车队编辑器**：支持 **1～12 支车队**、**每队 1 车或 2 车模式（最多 24 台同场）**、6 款 3D 车身切换 + 自定义车队涂装、4 项 10 点属性加点 + 5 大主动技能
  - **AI 回复一键自动解析**：把任意大模型（Claude / GPT / Gemini / DeepSeek / Grok / 豆包 / Qwen 等）的整段回复粘进代码框，自动识别 `drive(obs)`、1/2 号车加点与技能
  - **双控制模式**：
    - **👤 人类锁定驾驶**：在车库里把任意 1 台车设为人类控制，全场比赛锁定操控该车，与其他 AI 同场竞技
    - **🤖 全 AI 自由试驾**：若全场均为 AI，进游戏后随时按 `E` 或点击左侧排名接管任意赛车试驾，退出即无缝交回 AI 代码
  - **赛后实时成绩单**：完赛自动弹出车手总排名 + F1 积分车队榜，支持一键再赛、观看本场回放或返回车库调校
- **双规则体系**：
  - **`S2 平衡版`（默认）**：随机天气（55% 降雨概率，小/中/暴雨三档）、仅暴雨小概率触发红旗、更合理的雨地干胎曲线与**轮胎 30% 性能悬崖磨损**（1 套胎跑不完 5 圈，进站换胎博弈拉满）。
  - **`S1 经典版`**：完整保留第一届视频同款规则（第 2 圈固定暴雨 + 必出红旗免费修车换雨胎 + 第 4 圈末雨停放晴）。
- **内置第一届 6 大 AI 全部原始代码**：收录在 `ai_codes/season1/` 并打包为内置预设（`js/season1.js`），包含 v1 / v2 / v3 进化历程。

---

## 🚀 本地运行 / Quick Start

因为浏览器安全策略禁止 `file://` 直接 `fetch` 本地 3D 模型二进制文件，请用任意静态服务器打开项目根目录：

```bash
# Python 3
python -m http.server 8000

# 或 Node.js
npx serve .
```

然后浏览器访问：`http://localhost:8000/`

> 也可直接开启 **GitHub Pages**（指向仓库根目录）在线游玩！

---

## 🤖 如何让你的 AI 参赛 / How to Enter Your AI

1. 打开 [`ai_codes/AI参赛提示词模板.md`](ai_codes/AI参赛提示词模板.md)（或在游戏主菜单点击「📖 AI 写法」→ 一键复制）。
2. 把整段提示词发给任意大模型（Claude、GPT、Gemini、DeepSeek、Grok、豆包、Qwen 等）。
3. 进入游戏 →「开始游戏」→ 选一个存档进入 **3D 车库** → 选一支车队 → 切到「📋 粘贴 AI 代码」→ 把 AI 的整段回复直接粘贴进去。
4. 系统会自动提取 `script`、`cars`（1/2 号车加点与技能）和进站台词。
5. 建议先去「🧪 科目三测试场」跑一趟确认 0 报错，再点击「🏁 发车开赛」！

---

## 🎮 键位说明 / Controls

| 按键 | 功能 |
|---|---|
| `W` 或 `↑` | 油门加速 |
| `S` 或 `↓` | 行进中 ABS 刹车；停稳后自动挂 `R` 倒车 |
| `A / D` 或 `← / →` | 速敏转向 |
| `Space (空格)` | 手刹漂移（集满漂移条松开触发出弯小喷） |
| `E` | 释放专属技能（氮气 / EMP / 导弹 / 护盾 / 香蕉三连）；进入维修通道后按 `E` 开启自动接管进出站 |
| `Q` | 开启 / 取消 **BOX 进站维修**（抬起维修区闸门，可手动开入或按 `E` 自动接管） |
| `Shift` / `Ctrl` | 升档 / 降档（随时拨片切入 6 速手动挡 `MT`） |
| `R` | 切换 `自动挡 (AT)` / `手动挡 (MT)` |
| `C` | 循环切换驾驶与赛事视角 |
| `V`（按住） | 按住看后视镜，松手秒回当前视角 |
| `T` | 全 AI 模式下接管试驾 / 交回 AI |
| `U` / `M` | 开关鼠标转向 / 静音音效 |

---

## 📁 目录结构 / Project Structure

```text
├── index.html                  # 开始界面 + 存档系统 + 3D 车库入口
├── game.html                   # 3D 赛道比赛主画面 + 回放与百场统计
├── css/
│   ├── menu.css                # 开始界面与 3D 车库样式
│   └── style.css               # 赛场转播 HUD 与结算弹窗样式
├── js/
│   ├── garage3d.js             # 独立 WebGL2 3D 旋转车模展台
│   ├── menu.js                 # 开始界面、三槽位存档、3D 车库逻辑
│   ├── track.js                # 大奖赛主赛道 & 720m 科目三测试赛道
│   ├── sim.js                  # 60Hz 确定性赛车物理、技能、天气与轮胎引擎
│   ├── renderer3d.js           # WebGL2 3D 赛场与动态光照渲染器
│   ├── audio.js                # 零素材 WebAudio 引擎声/漂移/雷雨合成器
│   ├── season1.js              # 第一届 6 大 AI 车队 v1~v3 预设包
│   ├── batch_core.js           # 百场无头批量统计核心（Web Worker & Node 共用）
│   ├── studio.js               # 赛事回放录制与智能导播镜头
│   └── main.js                 # 赛场交互控制、人类锁定与赛后排名结算
├── assets/
│   ├── cars_processed/         # 6 款定制去标减面 3D 车模二进制包
│   └── models/                 # 56 个 Kenney CC0 赛道建筑与自然资产
├── ai_codes/
│   ├── AI参赛提示词模板.md       # 给大模型发题的标准 Prompt
│   └── season1/                # 第一届 6 大 AI 原始提交记录 (v1~v3)
├── CREDITS.md                  # 3D 车模 CC-BY 4.0 与环境资产 CC0 署名
└── LICENSE                     # 代码 MIT 开源协议
```

---

## 📜 开源协议与素材署名 / License & Credits

- 本项目源代码采用 **MIT License** 开源（详见 [LICENSE](LICENSE)）。
- 3D 赛车模型基于 Sketchfab 原作者 **CC Attribution 4.0 (CC-BY 4.0)** 开源作品改编，赛道环境模型来自 Kenney **CC0** 资产包。完整作者署名与原模型链接见 [CREDITS.md](CREDITS.md)。
