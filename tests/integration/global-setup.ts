import { startIntegrationServer } from './helpers/boot'

/**
 * 集成层全局启动：整个集成测试组共用一个真实进程与磁盘 SQLite。
 *
 * 端口与基础地址通过 `INTEGRATION_BASE_URL` 传给测试用例。
 */
export default async function setup(): Promise<() => Promise<void>> {
    const server = await startIntegrationServer()
    process.env.INTEGRATION_BASE_URL = server.baseUrl
    return async () => {
        await server.stop()
    }
}
