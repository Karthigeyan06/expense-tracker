import { useState, useEffect } from 'react'
import { createClient } from '@supabase/supabase-js'
import { Doughnut } from 'react-chartjs-2'
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js'
import clsx from 'clsx'
import './App.css'

// Register Chart.js components
ChartJS.register(ArcElement, Tooltip, Legend)

// Initialize Supabase client
const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || '',
  import.meta.env.VITE_SUPABASE_KEY || ''
)

function App() {
  const [expenses, setExpenses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showModal, setShowModal] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    amount: '',
    category: 'food',
    type: 'expense', // 'expense' or 'income'
  })

  // Fetch expenses from Supabase on mount
  useEffect(() => {
    fetchExpenses()
  }, [])

  const fetchExpenses = async () => {
    try {
      setLoading(true)
      setError(null)
      
      const { data, error: err } = await supabase
        .from('expenses')
        .select('*')
        .order('date', { ascending: false })

      if (err) {
        console.error('Supabase error:', err)
        throw err
      }
      console.log('Fetched expenses:', data)
      setExpenses(data || [])
    } catch (err) {
      console.error('Error fetching expenses:', err)
      setError('Failed to load expenses: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  // Calculate totals and format in INR
  const totals = expenses.reduce(
    (acc, exp) => {
      // Normalize type to lowercase to handle mixed-case data (e.g., "Income", "EXPENSE")
      const typeNormalized = (exp.type || '').toLowerCase()
      if (typeNormalized === 'income') {
        acc.income += exp.amount
      } else if (typeNormalized === 'expense') {
        acc.expense += exp.amount
      } else if (typeNormalized === 'savings') {
        acc.savings += exp.amount
      }
      return acc
    },
    { income: 0, expense: 0, savings: 0 }
  )
  // Balance = Income - Expense - Savings
  const balance = totals.income - totals.expense - totals.savings

  // Format currency in Indian Rupees
  const formatINR = (value) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
    }).format(value)
  }

  // Prepare chart data (expenses only)
  const expensesByCategory = expenses
    .filter((exp) => (exp.type || '').toLowerCase() === 'expense')
    .reduce((acc, exp) => {
      const idx = acc.findIndex((item) => item.category === exp.category)
      if (idx >= 0) {
        acc[idx].amount += exp.amount
      } else {
        acc.push({ category: exp.category, amount: exp.amount })
      }
      return acc
    }, [])

  const chartData = {
    labels: expensesByCategory.map((item) => item.category),
    datasets: [
      {
        label: 'Expenses by Category',
        data: expensesByCategory.map((item) => item.amount),
        backgroundColor: [
          '#FF6B6B',
          '#4ECDC4',
          '#45B7D1',
          '#FFA07A',
          '#98D8C8',
          '#F7DC6F',
          '#BB8FCE',
          '#85C1E2',
        ],
        borderColor: '#fff',
        borderWidth: 2,
      },
    ],
  }

  // Handle form submission
  const handleAddExpense = async (e) => {
    e.preventDefault()
    if (!formData.date || !formData.amount) {
      setError('Please fill in all fields')
      return
    }

    try {
      const { error: err } = await supabase.from('expenses').insert([
        {
          date: formData.date,
          amount: parseFloat(formData.amount),
          category: formData.category,
          type: formData.type,
        },
      ])

      if (err) throw err

      // Reset form and close modal
      setFormData({ date: new Date().toISOString().split('T')[0], amount: '', category: 'food', type: 'expense' })
      setShowModal(false)
      setError(null)

      // Refresh expenses
      await fetchExpenses()
    } catch (err) {
      console.error('Error adding expense:', err)
      setError('Failed to add expense')
    }
  }

  // Handle delete with confirmation
  const handleDeleteExpense = async (id) => {
    try {
      const { error: err } = await supabase.from('expenses').delete().eq('id', id)

      if (err) throw err

      setDeleteConfirm(null)
      setError(null)
      await fetchExpenses()
    } catch (err) {
      console.error('Error deleting expense:', err)
      setError('Failed to delete expense')
    }
  }

  const categories = ['food', 'transport', 'entertainment', 'utilities', 'health', 'other']

  return (
    <div className="app">
      {/* Top Info Bar - Always visible, Balance is primary */}
      <div className="info-bar">
        <div className="info-card balance primary">
          <span className="label">Balance</span>
          <span className={clsx('amount', balance < 0 && 'negative')}>
            {formatINR(balance)}
          </span>
        </div>
        <div className="info-card income">
          <span className="label">Income</span>
          <span className="amount">{formatINR(totals.income)}</span>
        </div>
        <div className="info-card expense">
          <span className="label">Expense</span>
          <span className="amount">{formatINR(totals.expense)}</span>
        </div>
        <div className="info-card savings">
          <span className="label">Savings</span>
          <span className={clsx('amount', totals.savings < 0 && 'negative')}>
            {formatINR(totals.savings)}
          </span>
        </div>
      </div>

      {/* Main Content */}
      <div className="main-content">
        {/* Chart Section */}
        {expensesByCategory.length > 0 && (
          <div className="chart-container">
            <h2>Expense Breakdown</h2>
            <Doughnut data={chartData} options={{ responsive: true, maintainAspectRatio: true }} />
          </div>
        )}

        {/* Error Message */}
        {error && <div className="error-banner">{error}</div>}

        {/* Transactions Table */}
        <div className="transactions-table">
          <h2>Transactions</h2>
          {loading ? (
            <p className="loading">Loading...</p>
          ) : expenses.length === 0 ? (
            <p className="empty-state">No transactions yet. Add one to get started!</p>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Category</th>
                    <th>Type</th>
                    <th className="amount-column">Amount</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((exp) => (
                    <tr key={exp.id} className={clsx('transaction-row', (exp.type || '').toLowerCase())}>
                      <td className="date-cell">
                        {new Date(exp.date).toLocaleDateString('en-IN')}
                      </td>
                      <td className="category-cell">
                        <span className="category-badge">{exp.category || '—'}</span>
                      </td>
                      <td className="type-cell">
                        <span className={clsx('type-badge', (exp.type || '').toLowerCase())}>
                          {exp.type.charAt(0).toUpperCase() + exp.type.slice(1)}
                        </span>
                      </td>
                      <td className="amount-cell">
                        <span className={clsx('amount', (exp.type || '').toLowerCase())}>
                          {(exp.type || '').toLowerCase() === 'income' ? '+' : '-'}{formatINR(exp.amount)}
                        </span>
                      </td>
                      <td className="action-cell">
                        <button
                          className="delete-btn"
                          onClick={() => setDeleteConfirm(exp.id)}
                          title="Delete transaction"
                        >
                          ✕
                        </button>
                        {deleteConfirm === exp.id && (
                          <div className="delete-confirm-popup">
                            <p>Delete?</p>
                            <button
                              className="confirm-btn cancel"
                              onClick={() => setDeleteConfirm(null)}
                            >
                              No
                            </button>
                            <button
                              className="confirm-btn delete"
                              onClick={() => handleDeleteExpense(exp.id)}
                            >
                              Yes
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Floating Action Button */}
      <button
        className="fab"
        onClick={() => setShowModal(true)}
        title="Add new transaction"
      >
        +
      </button>

      {/* Bottom Sheet Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h2>Add Transaction</h2>

            <form onSubmit={handleAddExpense}>
              <div className="form-group">
                <label htmlFor="date">Date</label>
                <input
                  id="date"
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="type">Type</label>
                <select
                  id="type"
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                >
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                  <option value="savings">Savings</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="amount">Amount</label>
                <input
                  id="amount"
                  type="number"
                  placeholder="0.00"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  required
                />
              </div>

              {formData.type === 'expense' && (
                <div className="form-group">
                  <label htmlFor="category">Category</label>
                  <select
                    id="category"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat.charAt(0).toUpperCase() + cat.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button type="submit" className="submit-btn">
                Add Transaction
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
