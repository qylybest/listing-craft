# ListingCraft

把商品笔记生成可粘贴的 Etsy / Shopify 上架文案：标题、卖点、描述、标签和 Meta。

## 本地运行

```bash
pnpm install
pnpm dev
```

打开 [http://localhost:3000](http://localhost:3000)。

没有 `OPENAI_API_KEY` 时进入演示模式：

- 只使用你填写的商品名、材质尺寸和受众
- 不编造物流、包装、认证或折扣
- 标签按单词截断，并遵守 Etsy 20 字符 / Shopify 25 字符
- 输出语言选 English 或 Chinese 时，演示草稿会用对应语言；其他语言目前仍用英文骨架，商品原文会保留

配置 API 后才会按所选语言做完整 AI 生成。接口兼容 OpenAI，默认示例见 `.env.example`。

## 收款

`NEXT_PUBLIC_CHECKOUT_URL` 未配置时，页面会写明收款未开通，也不会用 3 次免费额度把生成锁死。

## 批量导出

一次最多 20 个商品。每行一个，用 `|` 或 Tab 分隔：

```text
商品名 | 材质尺寸和卖点 | 受众
```

生成后可下载核对用 CSV，列包括标题、卖点、描述、标签和 Meta。这不是 Etsy 或 Shopify 的官方导入模板，发布前仍要逐条核对。

## 平台限制

| 平台 | 标题 | 标签 |
| --- | --- | --- |
| Etsy | 最多 140 字符 | 最多 13 个，每个最多 20 字符 |
| Shopify | 最多 70 字符 | 最多 10 个，每个最多 25 字符 |
