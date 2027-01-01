import run, { setup } from './roam.mjs'
export async function trip(page) {
  await setup(page)
  await run(page)
}
