# 🎬 视频链接智能下载工具

这是一个基于 `yt-dlp` 和 `Playwright` 的命令行工具，可自动识别并下载来自多个短视频平台（如 **抖音**、**哔哩哔哩**、**YouTube** 等）的原始无水印视频。

对于 **抖音**，采用专用解析逻辑，获取真实视频地址；其他平台统一使用 `yt-dlp` 实现高清音视频下载。

---

## ✨ 功能特点

- ✅ **自动识别平台类型**：输入分享链接即可判断平台类型（抖音、B站、YouTube 等）
- 📥 **快速下载音视频**：视频和音频分离下载，保证高质量
- 🧼 **抖音无水印解析**：专为抖音设计，获取真实地址，绕过水印限制
- 🖥️ **命令行操作简洁直观**：适合批处理和自动化脚本集成
- 🌐 **多平台支持扩展性强**：基于 yt-dlp，支持平台丰富

---

## 🧰 使用方法

### 1️⃣ 安装依赖

确保 Python 3.7 及以上版本已安装。

安装依赖：

```bash
pip install -r requirements.txt
```

安装 Playwright 浏览器驱动（仅首次）：

```bash
playwright install
```

---

### 2️⃣ 命令行使用

```bash
python main.py <视频分享链接>
```

示例：

```bash
python main.py https://v.douyin.com/xxxxx/
```

程序会自动识别平台，并下载对应视频及音频资源。

---

### 3️⃣ Web 页面使用（简易）

安装依赖后启动：

```bash
python web_app.py --host 127.0.0.1 --port 8000
```

打开浏览器访问：

```text
http://127.0.0.1:8000
```

在页面中输入链接后，后端会调用 `main_api.py` 执行下载任务，完成后可在页面直接下载生成文件。

> 说明：抖音链路仍依赖 Playwright 浏览器内核，因此首次仍需执行 `playwright install`。

---

### 4️⃣ Docker 部署

项目已提供 `Dockerfile` 和 `docker-compose.yml`。

#### 使用 Docker Compose（推荐）

```bash
docker compose up -d --build
```

启动后访问：

```text
http://127.0.0.1:8000
```

默认已挂载以下目录用于持久化：

- `./downloads` → `/app/downloads`
- `./data` → `/app/data`

停止服务：

```bash
docker compose down
```

#### 使用 Docker 命令

```bash
docker build -t link2video:latest .
docker run -d \
  --name link2video-app \
  -p 8000:8000 \
  -v "$(pwd)/downloads:/app/downloads" \
  -v "$(pwd)/data:/app/data" \
  link2video:latest
```

> 若你需要在容器中复用本地 `cookies.txt`，可在 `docker-compose.yml` 中自行增加文件挂载（确保宿主机文件已存在）。

---

## 📂 下载路径说明

所有下载内容将保存在：

```
./downloads/<平台名>/<视频标题>.mp4
```

例如：

```
./downloads/douyin/小猫跳舞.mp4
./downloads/youtube/Funny_Video.mp4
```

---

## 📌 当前支持平台

| 平台名称 | 处理方式   | 支持下载 |
|----------|------------|----------|
| 抖音     | Playwright | ✅ 无水印 |
| 哔哩哔哩 | yt-dlp     | ✅        |
| YouTube  | yt-dlp     | ✅        |
| 其他平台 | yt-dlp     | ✅（支持 yt-dlp 的平台）|

> 🔗 可参考 [yt-dlp 支持平台列表](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md)

---

## 🛠️ 技术栈

- Python 3
- [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- Playwright（用于抖音页面模拟解析）
- requests、re、os 等标准库

---

## 📁 项目结构（示意）

```
.
├── main.py            # 主程序入口
├── process/
│   └── douyin.py          # 抖音专用解析逻辑
├── downloads/             # 视频保存路径
├── requirements.txt       # 依赖文件
└── README.md              # 项目说明文档
```


## 🤝 贡献

欢迎提交 PR 或 Issue：

- 添加新平台支持（如快手、小红书）
- 优化解析流程与错误处理
- 改进用户体验与交互提示

---

## 📄 License

本项目采用 [MIT License](./LICENSE) 开源协议。


---

## ⚠️ 免责声明

本工具仅供学习与技术研究使用，请勿用于任何违反平台服务协议或侵犯他人权益的行为。

使用者需对自己的使用行为负责，因使用本工具下载、传播、修改他人内容所引发的一切法律纠纷及后果，均与作者无关。

如涉及版权问题，请联系原视频平台或相关内容创作者处理。

---
