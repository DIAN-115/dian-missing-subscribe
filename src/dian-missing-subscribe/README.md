# 缺集自动订阅 · 0.1.0 源码

`dian-missing-subscribe/` 是这个插件的未加密源码，供阅读和改代码，不是安装包。

```
dian-missing-subscribe/
├─ plugin.json     # 清单：入口、任务、权限声明
├─ jobs/
│  ├─ scan.js     # 定时扫描：按规则找缺集，建/合并订阅
│  ├─ audit.js    # 每 10 分钟核对订阅，接管池里账本外条目
│  ├─ hook.js     # 宿主事件兜底触发扫描
│  ├─ watch.js    # 监听媒体库入库，变化后补跑一轮
│  └─ lib/        # 存储、规则归一化、Emby/TMDB/订阅池查询、缓存等
└─ ui/
   ├─ page.js     # 页面入口，export mount(element, ctx)
   ├─ styles.js   # 主题变量与样式
   ├─ lib.js      # 页面工具函数
   └─ icon.svg
```

## 约定

- 页面和静态资源放 `ui/`，后台代码放 `ui/` 之外；后台没有 DOM、没有 `fetch`，统一走 `ctx.api` / `ctx.storage` / `ctx.sleep`。
- 存储键：`config` / `rules` / `subs` / `cooldown` / `history` / `last_run`。

## 编译

明文包不能直接上架。改完后在宿主编译 MCP 里编译出 `protected-v4` 的 `.dian115p`，放到仓库根目录，再更新 `plugin-market/v3/index.json` 的版本与包地址。
