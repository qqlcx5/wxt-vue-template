# 项目前端开发与 UI 规范

## 1. 组件库与图标强制规范
- **统一使用 Apple HIG 组件库（`@/components/ui`）**：所有交互控件（`Button`、`Switch`、`Checkbox`、`Select`、`Slider`、`SegmentedControl`、`Progress`、`Badge`、`Card`、`DropdownMenu`、`Tooltip`、`Toast`、`Skeleton`、`Empty`、`Dialog` 等）必须优先从 `@/components/ui` 导入使用，**禁止**手写原生 `<select>`、`<input type="checkbox">`、`<input type="range">` 等粗糙控件。
- **统一使用 Lucide 矢量图标（`i-lucide-*`）**：所有界面状态、按钮、导航、徽章图标均使用 UnoCSS `@iconify-json/lucide` 提供的 `i-lucide-*` 类名，**禁止**在 UI 界面中使用原生 Emoji 充当功能图标。
- **Reka UI v2 绑定约定**：`Checkbox`、`Switch`、`Select`、`SegmentedControl`、`Slider` 统一使用 `v-model` 进行双向绑定（不要使用 `v-model:checked`）。
- **SVG 与 UnoCSS `presetAttributify` 兼容约定**：在 `<svg>` `<text>` 中设置字号或字重时，必须使用内联样式（如 `style="font-size: 10px; font-weight: 600"`），禁止使用裸属性 `font-size="10"`（会被 Attributify 解析为 `rem` 单位导致字号异常放大）。

## 2. 参考文档
- 组件完整用法：[docs/UI_COMPONENTS.md](docs/UI_COMPONENTS.md)
- UnoCSS 设计令牌：[docs/UNOCSS_GUIDE.md](docs/UNOCSS_GUIDE.md)
- WXT 扩展 API：[docs/WXT_EXTENSION_API.md](docs/WXT_EXTENSION_API.md)
