import 'dotenv/config'
import mongoose from 'mongoose'

let connection
export async function connect() {
  if (mongoose.connection.readyState === 1) return
  const uri = process.env.MONGODB_URI
  if (process.env.VERCEL && !uri) {
    throw Object.assign(new Error('MONGODB_URI is missing from the deployment.'), { status: 503 })
  }
  connection ??= mongoose.connect(uri || 'mongodb://127.0.0.1:27017/pidilite_procurement', {
    ...(/^mongodb(?:\+srv)?:\/\/[^/?]+\/?(?:\?|$)/.test(uri || '') && { dbName: 'pidilite_procurement' }),
    serverSelectionTimeoutMS: 8000,
  }).finally(() => { connection = undefined })
  await connection
}
export const db = () => mongoose.connection.db
export const decimal = value => mongoose.Types.Decimal128.fromString(value)
export const monthsFor = fy => Array.from({ length: 12 }, (_, index) => {
  const month = (index + 3) % 12 + 1
  return `${fy + Number(month < 4)}-${String(month).padStart(2, '0')}`
})
export const categories = ['Category I', 'Category II', 'Category III']
const categoryAliases = new Map([
  ['Cat I', 'Category I'], ['Cat II', 'Category II'], ['Cat III', 'Category III'],
  ['II', 'Category II'], ['III', 'Category III'],
])
export const normalizeCategory = category => categoryAliases.get(category) ?? category
export const displayCategory = category => {
  const normalized = normalizeCategory(category)
  return categories.includes(normalized) ? normalized : 'Other / uncategorized'
}
export function categoryMatch(category) {
  const aliases = [...categoryAliases.keys()]
  return category === 'Other / uncategorized'
    ? { $nin: [...categories, ...aliases] }
    : { $in: [category, ...aliases.filter(alias => normalizeCategory(alias) === category)] }
}
export const measures = ['plastic', 'recycled']

export const materialFields = {
  materialCode: 'Material Code',
  materialDescription: 'Material Description',
  plant: 'Plant',
  grNumber: 'GR Number',
  uom: 'Uom',
  grQuantity: 'GR Qty.',
  materialGroupDescription: 'Material Group Description',
  pmCategory: 'PM CATEGORY',
}
