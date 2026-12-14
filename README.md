# 刮刮卡

活动刮刮卡：奖项按权重**先把结果定好**，再盖一层涂层，刮开只是揭晓——可核对、不作弊。
一次能生成一整批卡逐张刮，记录可导出、可打印。纯前端、零依赖。

- 官网入口：<https://studio.jevious.top/>
- 在线使用：<https://zhangshaohua12138.github.io/studio-scratch/>

## 功能

- **概率配置**：每行「奖项,权重」，权重越大越容易中；结果在画涂层之前由 `crypto.getRandomValues` 种子决定，并记下种子，事后可按种子复核。空行忽略，权重缺省或非正数按 1；中文逗号、制表符也能分隔。
- **批量生成**：一次 1–50 张，每张独立结果；带卡号（NO. 01…），上一张/下一张翻页查看，已揭晓的卡切回仍保持揭晓状态，未揭晓的卡切回会重新涂层。
- **刮开方式**：Pointer Events，鼠标、触摸、触控笔同一套逻辑；刮开约一半自动全部揭晓（实现常量 `THRESHOLD = 0.55`，刮开面积抽样比超过它即判定），「直接揭晓」用于补发或演示，连点只记 1 条。
- **涂层质感**：Canvas 线性渐变 + 斜向高光 + 随机噪点 + 细斜纹，不是纯色块；按 `devicePixelRatio`（上限 2）缩放，手机不糊。
- **记录汇总**：每个奖项中了几张一目了然；记录表含卡号、奖项、时间、种子；导出 CSV、打印批次清单（序号/奖项/状态/时间/种子）。
- **持久化**：奖项、卡片、记录都走数据层（本地前缀 `studio-scratch-`），刷新不丢。
- **多人共享**：数据层默认连工作室统一后端，连得上就多台设备共用同一批卡与记录；连不上自动用本机，徽标显示「本地模式（离线）」，功能不断。

## 使用场景

节日活动、门店抽奖、会议互动、课堂奖励；也可打印批次清单对照实体卡发放。

## 技术

- 单个 `index.html` + `assets/tool-scratch.js`；共享 `assets/style.css`、`assets/tool.css`、`assets/main.js`（只读复用）。
- Canvas 2D：`destination-out` 擦除涂层，抽样统计透明像素比例判断刮开面积（步长 `max(8, round(canvas.width/90))`，alpha < 40 记为透明）；阈值判定在 `pointermove` 每 8 次、以及 `pointerup / pointercancel / pointerleave` 时各判一次。
- 数据层 `assets/store-scratch.js` → `assets/studio-store.js`，业务代码不直接碰 `localStorage`。
- 无构建、无依赖、无 CDN、无外部字体与音频。

## 算法规格（可复核）

- **种子**：`crypto.getRandomValues(Uint32Array(1))[0]`，范围 0…4294967295；无 `crypto` 时才退 `Math.random`。
- **结果映射**：`W = Σ 各奖项权重`，`r = (seed / 4294967296) * W`；按奖项顺序累加权重，第一个「累加值 > r」的奖项即结果，都不过则取最后一个。奖项为空时兜底「谢谢参与」。
- **字段**：卡片 `{ no, batch, prize, seed, ts }`；揭晓记录 `{ card, no, prize, seed, ts, seq }`（`card` = 卡片 id，`seq` = 记录序号 1..N）。

### 复核样张（默认权重：一等奖 1，二等奖 3，三等奖 8，谢谢参与 18，W = 30）

| 种子 | r = seed/4294967296×30 | 落入区间 | 结果 | 依据 |
|---|---|---|---|---|
| 123456 | 0.0009 | [0,1) | 一等奖 | 累加 1 > r |
| 1023300000 | 7.1477 | [4,12) | 三等奖 | 累加 4 不够，累加 12 > r |
| 2000000000 | 13.9698 | [12,30) | 谢谢参与 | 累加 12 不够，累加 30 > r |

手算示例：`seed = 123456` → `r = (123456 / 4294967296) * 30 = 0.000862`；一等奖累加 1，`r < 1` 成立 → 结果**一等奖**。
边界：`seed = 0` → r = 0 → 一等奖；`seed = 4294967295` → r ≈ 30 → 谢谢参与。

## 数据层

`window.ScratchStore`（由 `assets/store-scratch.js` 调 `StudioStore.create('scratch')` 得到），方法均返回 Promise：`get / set / list / push / remove / clear`。另有 `status() / onStatus(fn) / mode() / label()`，状态徽标 `#storeStatus` 显示「已连接」或「本地模式（离线）」。

- `local`：`localStorage`，键为 `studio-scratch-<session>:s:<key>`（单项状态，如 `prizes`）与 `studio-scratch-<session>:c:<collection>`（集合，`cards` / `winners`）。`<session>` 默认 `s` + 当天日期（如 `s20261215`）。
- `remote`：`fetch(`${window.STUDIO_API || '/api'}/scratch/...`)`
  - `GET  /scratch/state?key=<key>&session=<sid>` → `{ value }`
  - `PUT  /scratch/state` body `{ key, value, session }`
  - `GET  /scratch/items?collection=cards|winners&session=<sid>` → `{ items: [...] }`
  - `POST /scratch/items` body `{ collection, session, item: { no, prize, seed, ts, card, seq } }`
  - `DELETE /scratch/items/<id>?session=<sid>`
  - `DELETE /scratch/items?collection=cards&session=<sid>`（整批清空）

默认就先试 remote；任何一次请求失败即整体回退本机（不中断），标签显示「本地模式（离线）」。要强制本机：`?store=local` 或 `window.STUDIO_STORE_MODE = 'local'`；换后端：`?api=`。

## 本地运行

```bash
cd studio-scratch
python -m http.server 8000
```

打开 <http://localhost:8000/>。Service Worker 需要 http(s)，`file://` 下自动跳过。

## 部署

GitHub Pages：`main` 分支根目录，推送即自动更新。资源带 `?v=20261215a`（`index.html` 中 6 处），`sw.js` 的 `CACHE = 'studio-scratch-v20261215a'` 与 `V = '?v=20261215a'` 同步，改完资源两者一起 +1。

## 更新日志

### 2026-12-15

- 口径统一：README 的「约 55%」改为「约一半」，与页面说明、官网 demo 一致；代码 `THRESHOLD = 0.55` 不变（唯一常量，不解释小数）。
- README 数据层与实现对账：本地键改为 `studio-scratch-<session>:s|c:<key>`（原写 `studio-scratch-records-*` 不实）；补 remote 的 `session` 参数与 `/items` 请求体；补「多人共享」一条（Q-2，按 PRD 建议口径）。
- README 补「算法规格（可复核）」与 3 条复核样张（种子 123456 / 1023300000 / 2000000000 → 一等奖 / 三等奖 / 谢谢参与），qa 验 AC-03 可直接用。
- 资源版本号 `20261214l` → `20261215a`：`index.html` 6 处 `?v=`、`sw.js` 的 `CACHE` 与 `V` 同步，旧缓存在 `activate` 时被清。
- 行为与数据契约未改（`tool-scratch.js` 逻辑、store 六件套、`/api` 路径均不动）。

### 2026-12-14

- 奖项支持权重；结果在涂层之前定好并记录种子，可复核。
- 支持批量生成 1–50 张、翻页查看、按卡号打印批次清单。
- 刮开约一半自动揭晓；鼠标/触摸统一用 Pointer Events。
- 涂层改为渐变 + 噪点 + 斜纹的自然质感。
- 记录汇总与 CSV 导出；新增数据层 `assets/store-scratch.js`（local/remote，失败回退）。
- 新增使用说明、`manifest.json`、`sw.js` 离线缓存，视觉统一到暖白 / 墨 / 陶土橙。

### 2026-12-09

- 初始版本：随机奖项、涂层刮开、自动揭晓、记录导出。
