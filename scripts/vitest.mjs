// 以磁碟上的真實路徑啟動 vitest。
//
// Windows 上若 cwd 的磁碟代號大小寫與實際不同(例如 VS Code 以 d:\ 開啟工作區),
// vitest 的 worker 會從 file:///d:/... 載入,而測試檔與 setup 檔 import 的 vitest
// 被解析成 file:///D:/...。Node 把兩者當成不同模組,setup 檔裡的 afterEach 便會
// 報「Vitest failed to find the current suite」,所有測試檔都載不起來。
import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

process.chdir(realpathSync.native(process.cwd()))
const cli = realpathSync.native(resolve('node_modules/vitest/vitest.mjs'))
await import(pathToFileURL(cli).href)
