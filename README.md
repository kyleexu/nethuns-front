# Nethuns Front

Nethuns 的 Web 前端。当前第一阶段是回测报告浏览器：读取 `nethuns` 已导出的 HTML 报告，展示收益、K 线、RSI、订单和成交。

## 环境

- Node.js 20+
- 本地已启动的 nethuns 后端（默认 `http://localhost:8080`）

## 启动

先启动后端：

```bash
cd ../nethuns
./start.sh
```

如果只是查看已有报告，也可以：

```bash
cd ../nethuns/app
mvn spring-boot:run
```

再启动前端：

```bash
npm install
npm run dev
```

浏览器打开 [http://localhost:5173](http://localhost:5173)。开发服务器会把 `/api` 代理到 `http://localhost:8080`。

## 当前能力

- `/` 列出 `alpha/export` 中的回测报告
- `/reports/:id` 查看单份报告的摘要、资金曲线、K 线、RSI、订单和成交

后续会加回测控制台和仿真盘看板。实盘下单尚未实现，前端不做下单页。
