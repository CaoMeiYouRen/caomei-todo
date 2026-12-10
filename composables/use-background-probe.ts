import { onScopeDispose, ref, type Ref } from 'vue'

/**
 * 背景图探针：加载失败时回退纯色头部。
 *
 * 关键约束：换取地址后，旧探针的 onerror 不能改变新地址的状态——
 * 快速切换列表 / 版本号刷新时，旧请求晚到会把新背景误判为失败。
 */

export interface ProbeImage {
    onerror: (() => void) | null
    src: string
}

export interface BackgroundProbe {
    failed: Ref<boolean>
    probe: (url: string | null | undefined) => void
    cancel: () => void
}

export function createBackgroundProbe(createImage: () => ProbeImage = () => new Image() as unknown as ProbeImage): BackgroundProbe {
    const failed = ref(false)
    let current: { url: string, image: ProbeImage } | null = null

    function cancel(): void {
        if (!current) {
            return
        }
        current.image.onerror = null
        // 置空 src 释放请求；浏览器可能对空串发一次请求，赋值前先移除回调。
        current.image.src = ''
        current = null
    }

    function probe(url: string | null | undefined): void {
        cancel()
        failed.value = false
        if (!url) {
            return
        }
        const image = createImage()
        current = { url, image }
        image.onerror = () => {
            if (current?.url === url) {
                failed.value = true
            }
        }
        image.src = url
    }

    return { failed, probe, cancel }
}

/**
 * 组件内使用的探针，在作用域销毁时清理。
 */
export function useBackgroundProbe(): BackgroundProbe {
    const probeState = createBackgroundProbe()
    onScopeDispose(() => probeState.cancel())
    return probeState
}
