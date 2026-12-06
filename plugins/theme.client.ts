/**
 * 客户端主题初始化：读取 localStorage、应用 .dark、监听系统主题与移动密度。
 */
export default defineNuxtPlugin(() => {
    const { init } = useAppTheme()
    init()
})
