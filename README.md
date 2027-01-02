# Nethuns Front

Nethuns 的 Web 前端。布局是上方 Tab、左侧菜单，Tab 顺序为行情、指标、策略、回测、仿真盘。除登录页外，所有 `/api` 请求都会带上登录后保存的 Bearer token；SSE 行情流使用查询参数 `access_token`。

## 环境

- Node.js 20+
- 可访问的 nethuns 后端（开发默认 `http://localhost:8080`；本仓库常用 `.env.local` 指向 VPS）

## 启动

```bash
npm install
npm run dev
```

浏览器打开 [http://localhost:5173](http://localhost:5173)。开发服务器会把 `/api` 代理到 `NETHUNS_API_TARGET`（未设置时为 `http://localhost:8080`）。

示例 `.env.local`（本地前端连远端后端）：

```bash
NETHUNS_API_TARGET=http://124.220.15.193:4173
```

后端需配置 `NETHUNS_AUTH_USER` / `NETHUNS_AUTH_PASSWORD`；首次打开会进入登录页。token 过期或收到 401 时会自动退出并提示重新登录；同一账号第 4 次登录会踢掉最早会话，成功登录后主页会显示一条说明横幅。

生产构建：

```bash
npm run build
```

静态产物在 `dist/`，由 Nginx 等托管，并将 `/api` 反代到后端。

## 当前能力

- `/` 行情：选择交易对、周期，通过 SSE 接收实时报价和当前 K 线；断线回退 REST
- `/indicators` 指标库：SMA、EMA、RSI、MACD、布林带、ATR、ADX、KDJ、CCI、OBV、ROC、Donchian 等
- `/strategies` 策略列表与详情；`/strategies/new`、`/strategies/:id/edit` 编辑指标与买卖规则
- `/backtests` 回测列表与新建；`/backtests/:id` 查看任务与结果
- `/reports`、`/reports/:id` 浏览已导出回测报告
- `/paper` 仿真盘会话列表；`/paper/new`、`/paper/:id` 启动、查看与停止仿真
- `/fees` 手续费模板
- `/symbols` 标的：维护代码、市场、Futu/Binance 数据源、K 线周期与排序（写入后端 `symbol` 表）；顶栏 Tab 在「行情」与「指标」之间

实盘下单尚未实现，前端不做下单页。

## 与后端协作

仓库 [nethuns](https://github.com/kyleexu/nethuns) 提供 REST 与 SSE。仿真盘路径为 `/api/papers`；标的读写为 `/api/symbols`。本地开发时通常只跑前端，后端在 VPS 由 `nethuns.service` 运行。