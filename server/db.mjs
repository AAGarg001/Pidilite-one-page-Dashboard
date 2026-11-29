import 'dotenv/config'
import mongoose from 'mongoose'

export const connect = () => mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pidilite_procurement')
export const db = () => mongoose.connection.db
export const decimal = value => mongoose.Types.Decimal128.fromString(value)
export const monthsFor = fy => Array.from({ length: 12 }, (_, index) => {
  const month = (index + 3) % 12 + 1
  return `${fy + Number(month < 4)}-${String(month).padStart(2, '0')}`
})
export const categories = ['Category I', 'Category II', 'Category III']
export const displayCategory = category => categories.includes(category) ? category : 'Other / uncategorized'
export const measures = ['plastic', 'recycled']
