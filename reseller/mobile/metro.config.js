const { getDefaultConfig } = require('expo/metro-config')
const fs = require('fs')
const path = require('path')

const config = getDefaultConfig(__dirname)
// أدوات التنسيق مشتركة مع اللوحة على الويب (reseller/src/lib)، لا نسخة ثانية منها.
// وnode_modules قد يكون وصلة إلى قرص آخر (مسار المجلد طويل على OneDrive)، فيُراقَب موضعه الحقيقي.
const nm = fs.realpathSync(path.join(__dirname, 'node_modules'))
config.watchFolders = [path.resolve(__dirname, '../src/lib'), ...(nm.startsWith(__dirname) ? [] : [nm])]
module.exports = config
