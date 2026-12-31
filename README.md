# Nethuns Front

Nethuns 的 Web 前端。页面按 Tab 分成行情、报告和回测：行情读取 Futu / Binance，报告浏览已导出结果，回测提交任务并查看进度。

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

- `/` 行情页，选择交易对、周期后通过 SSE 接收实时报价和当前 K 线；断线时回退 REST
- `/reports` 列出已导出报告
- `/reports/:id` 查看单份报告的摘要、资金曲线、K 线、指标、订单和成交
- `/backtest` 选择指标、编写买卖规则、提交回测并查看任务状态

后续会加仿真盘看板。实盘下单尚未实现，前端不做下单页。
