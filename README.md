# dian-missing-subscribe

DIAN115 v3 第三方插件「缺集自动订阅」独立仓库。根目录是可安装的正式包，插件源索引在 `plugin-market/v3/index.json`，明文源码在 `src/`。

## 插件源

```
https://raw.githubusercontent.com/DIAN-115/dian-missing-subscribe/main/plugin-market/v3/index.json
```

## 缺集自动订阅 0.1.5

读取 Emby 缺集，按规则逐季判断，自动在 DIAN115 创建或合并聚合订阅；核对时接管订阅池里账本外的条目。不推送通知。

### 安装

插件中心 → 第三方插件，上传根目录的 `dian-missing-subscribe-0.1.5.dian115p`；已装旧版选「更新」原地升级，配置、规则和订阅都会保留。

包地址：

```
https://raw.githubusercontent.com/DIAN-115/dian-missing-subscribe/main/dian-missing-subscribe-0.1.5.dian115p
```

### 使用

1. 打开插件，先在「规则」里加一条规则：包含/排除关键词、季范围、每季至少缺几集、媒体库和 Emby 实例。
2. 打开「自动运行」后按计划扫描；关掉则只能在页面上点「立即运行」。
3. 命中缺集的季会建订阅或并入已有订阅；每 10 分钟核对一次，整部剧从媒体库删除后自动取消对应订阅。

### 几点说明

- 除本插件自己建的订阅外，核对时还会接管订阅池里账本外的条目：读回账本纳入集数校正、补齐撤订与下架收尾；没有 TMDB 标识的条目跳过。
- 失败/异常进冷却（默认 7 天），冷却期内跳过同一季。
- 运行结果只写任务日志和插件页面，不发通知。
- 明文源码见 `src/dian-missing-subscribe/`；根目录的 `.dian115p` 是编译后的 v4 正式包，安装后不能再改代码。
