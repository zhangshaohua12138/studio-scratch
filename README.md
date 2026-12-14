# 刮刮卡

活动刮刮卡：奖项按权重**先把结果定好**，再盖一层涂层，刮开只是揭晓——可核对、不作弊。
一次能生成一整批卡逐张刮，记录可导出、可打印。纯前端、零依赖。

- 官网入口：<https://studio.jevious.top/>
- 在线使用：<https://zhangshaohua12138.github.io/studio-scratch/>

## 功能

- **概率配置**：每行「奖项,权重」，权重越大越容易中；结果在画涂层之前由 `crypto.getRandomValues` 种子决定，并记下种子，事后可按种子复核。
- **批量生成**：一次 1–50 张，每张独立结果；带卡号（NO. 01…），上一张/下一张翻页查看，已揭晓的卡切回仍保持揭晓状态。
- **刮开方式**：Pointer Events，鼠标与触摸同一套逻辑；刮开约 55% 自动全部揭晓，「直接揭晓」用于补发或演示。
- **涂层质感**：Canvas 线性渐变 + 斜向高光 + 随机噪点 + 细斜纹，不是纯色块；按 `devicePixelRatio`（上限 2）缩放，手机不糊。
- **记录汇总**：每个奖项中了几张一目了然；记录表含卡号、奖项、时间、种子；导出 CSV、打印批次清单（序号/奖项/状态/时间/种子）。
- **持久化**：奖项、卡片、记录都走数据层（本地前缀 `studio-scratch-*`），刷新不丢。

## 使用场景

节日活动、门店抽奖、会议互动、课堂奖励；也可打印批次清单对照实体卡发放。

## 技术

- 单个 `index.html` + `assets/tool-scratch.js`；共享 `assets/style.css`、`assets/tool.css`、`assets/main.js`（只读复用）。
- Canvas 2D：`destination-out` 擦除涂层，抽样统计透明像素比例判断刮开面积。
- 数据层 `assets/store-scratch.js`，业务代码不直接碰 `localStorage`。
- 无构建、无依赖、无 CDN、无外部字体与音频。

## 数据层

`window.ScratchStore`，方法均返回 Promise：`get / set / list / push / remove / clear`。

- `local`（默认）：`localStorage`，前缀 `studio-scratch-`；卡片在 `studio-scratch-records-cards`，记录在 `studio-scratch-records-winners`。
- `remote`：`fetch(`${window.STUDIO_API || '/api'}/scratch/...`)`
  - `GET  /scratch/state?key=<key>` → `{ value }`
  - `PUT  /scratch/state` body `{ key, value }`
  - `GET  /scratch/items?collection=cards|winners` → 数组
  - `POST /scratch/items` body `{ collection, no, prize, seed, ts, card, seq }`
  - `DELETE /scratch/items/<id>?collection=winners`
  - `DELETE /scratch/items?collection=cards`（整批清空）

切换：`window.STUDIO_STORE_MODE = 'remote'`（或 `?store=remote` 临时试）。remote 超时/非 2xx 自动回退 local，界面标签显示「本地模式（已回退）」。

## 本地运行

```bash
cd studio-scratch
python -m http.server 8000
```

打开 <http://localhost:8000/>。Service Worker 需要 http(s)，`file://` 下自动跳过。

## 部署

GitHub Pages：`main` 分支根目录，推送即自动更新。资源带 `?v=20261214a`，改完记得同步 `sw.js` 的 `CACHE` 名。

## 更新日志

### 2026-12-14

- 奖项支持权重；结果在涂层之前定好并记录种子，可复核。
- 支持批量生成 1–50 张、翻页查看、按卡号打印批次清单。
- 刮开阈值自动揭晓；鼠标/触摸统一用 Pointer Events。
- 涂层改为渐变 + 噪点 + 斜纹的自然质感。
- 记录汇总与 CSV 导出；新增数据层 `assets/store-scratch.js`（local/remote，失败回退）。
- 新增使用说明、`manifest.json`、`sw.js` 离线缓存，视觉统一到暖白 / 墨 / 陶土橙。

### 2026-12-09

- 初始版本：随机奖项、涂层刮开、自动揭晓、记录导出。
