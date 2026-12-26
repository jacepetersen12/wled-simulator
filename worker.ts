import { serve, type Post, type ToWorker } from './serve.ts'

/** The thread the simulated controllers run in: see serve.ts. */
const answer = serve(self as unknown as Post)
self.onmessage = (e: MessageEvent<ToWorker>) => answer(e.data)
