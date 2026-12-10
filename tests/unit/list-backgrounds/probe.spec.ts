import { describe, expect, it } from 'vitest'
import { createBackgroundProbe, type ProbeImage } from '../../../composables/use-background-probe'

function fakeImage(): ProbeImage & { fail: () => void } {
    const image: ProbeImage & { fail: () => void } = {
        onerror: null,
        src: '',
        fail: () => image.onerror?.(),
    }
    return image
}

describe('列表背景探针', () => {
    it('加载失败时标记失败', () => {
        const created: Array<ReturnType<typeof fakeImage>> = []
        const probe = createBackgroundProbe(() => {
            const image = fakeImage()
            created.push(image)
            return image
        })
        probe.probe('/api/lists/1/background?v=1')
        expect(probe.failed.value).toBe(false)
        created[0]!.fail()
        expect(probe.failed.value).toBe(true)
    })

    it('切换地址后旧地址的失败回调不影响新地址', () => {
        const created: Array<ReturnType<typeof fakeImage>> = []
        const probe = createBackgroundProbe(() => {
            const image = fakeImage()
            created.push(image)
            return image
        })
        probe.probe('/api/lists/1/background?v=1')
        probe.probe('/api/lists/1/background?v=2')
        expect(probe.failed.value).toBe(false)
        // 旧探针晚到的失败：已经解除回调，不应改变状态。
        created[0]!.fail()
        expect(probe.failed.value).toBe(false)
        created[1]!.fail()
        expect(probe.failed.value).toBe(true)
    })

    it('同一地址重复探测会重置失败状态', () => {
        const images: Array<ReturnType<typeof fakeImage>> = []
        const probe = createBackgroundProbe(() => {
            const image = fakeImage()
            images.push(image)
            return image
        })
        probe.probe('/b?v=1')
        images[0]!.fail()
        expect(probe.failed.value).toBe(true)
        probe.probe('/b?v=1')
        expect(probe.failed.value).toBe(false)
    })

    it('空地址不创建探针并清除失败状态', () => {
        const images: Array<ReturnType<typeof fakeImage>> = []
        const probe = createBackgroundProbe(() => {
            const image = fakeImage()
            images.push(image)
            return image
        })
        probe.probe('/b?v=1')
        images[0]!.fail()
        probe.probe(null)
        expect(probe.failed.value).toBe(false)
        expect(images).toHaveLength(1)
    })

    it('cancel 后旧回调失效', () => {
        const images: Array<ReturnType<typeof fakeImage>> = []
        const probe = createBackgroundProbe(() => {
            const image = fakeImage()
            images.push(image)
            return image
        })
        probe.probe('/c?v=1')
        probe.cancel()
        images[0]!.fail()
        expect(probe.failed.value).toBe(false)
    })
})
