# Nethuns Front

Nethuns 的 Web 前端。布局是上方 Tab、左侧菜单，Tab 顺序为行情、策略、回测、报告：行情读取 Futu / Binance，策略保存指标和买卖规则，回测选择已保存策略后再选交易对、时间范围和 K 线周期，报告浏览已导出结果。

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

浏览器打开 [http://localhost:5173](http://localhost:5173)。开发服务器会把 `/api` 代理到 `http://localhost:8080`。要连接其他后端，在 `.env.local` 里设置 `NETHUNS_API_TARGET=http://host:port`。

## 当前能力

- `/` 行情页，选择交易对、周期后通过 SSE 接收实时报价和当前 K 线；断线时回退 REST
- `/strategies` 策略列表，可查看、编辑、删除
- `/strategies/:id` 查看策略详情
- `/strategies/new`、`/strategies/:id/edit` 新建或编辑策略：名称、指标、买入条件、卖出条件、可选止损止盈
- `/reports` 列出已导出报告
- `/reports/:id` 查看单份报告的摘要、资金曲线、K 线、指标、订单和成交
- `/backtest` 选择已保存策略，再选交易对、时间范围和 K 线周期，提交回测并查看任务状态

后续会加仿真盘看板。实盘下单尚未实现，前端不做下单页。
