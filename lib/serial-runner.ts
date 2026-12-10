/**
 * 串行执行器：把异步任务排成一条链，避免「丢弃队列」与「上报队列」并发改写同一份 outbox。
 */
export function createSerialRunner(): <T>(task: () => Promise<T>) => Promise<T> {
    let tail: Promise<unknown> = Promise.resolve()
    return <T>(task: () => Promise<T>): Promise<T> => {
        const run = tail.then(task, task)
        // 链本身不因单个任务失败而中断。
        tail = run.catch(() => undefined)
        return run
    }
}
