import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, X, Info, Mail, ShieldCheck, SquarePen, ChevronDown, UsersRound, UserPlus, Pencil, Trash2, Search, ShieldPlus, UserRound, ChevronLeft, ChevronRight } from 'lucide-react'
import './users.css'

const localUsers = import.meta.env.DEV
  ? import.meta.glob<string[][]>('./users.local.json', { eager: true, import: 'default' })['./users.local.json']
  : undefined
const initial = (localUsers ?? [
  [
    "Sample User 1",
    "user1@example.com",
    "Admin",
    "21/05/2026",
    "10:31 am"
  ],
  [
    "Sample User 2",
    "user2@example.com",
    "Admin",
    "26/05/2026",
    "01:37 pm"
  ],
  [
    "Sample User 3",
    "user3@example.com",
    "Staff",
    "25/08/2026",
    "04:59 pm"
  ],
  [
    "Sample User 4",
    "user4@example.com",
    "Staff",
    "25/08/2026",
    "04:40 pm"
  ],
  [
    "Sample User 5",
    "user5@example.com",
    "Admin",
    "23/11/2026",
    "10:03 pm"
  ]
]).map(([name,email,role,date,time],id) => ({name,email,role,date,time,id}))
type Member = typeof initial[number]
const size = 5

export function Users() {
  const reducedMotion = useReducedMotion()
  const [toast, setToast] = useState<{ action: 'added' | 'updated' | 'deleted'; name: string }>()
  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(undefined), 4000)
    return () => window.clearTimeout(timeout)
  }, [toast])
  const [members,setMembers] = useState(initial)
  const [search,setSearch] = useState('')
  const [role,setRole] = useState('')
  const [page,setPage] = useState(0)
  const [selected,setSelected] = useState<Member>()
  const [deleting,setDeleting] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const matches = members.filter(m => (!role || m.role === role) &&
    (m.name + ' ' + m.email).toLowerCase().includes(search.trim().toLowerCase()))
  const start = page * size
  function open(member?: Member, remove = false) {
    setToast(undefined)
    setSelected(member)
    setDeleting(remove)
    dialog.current?.showModal()
  }
  function reset() {
    setSearch('')
    setRole('')
    setPage(0)
  }
  return <main className="directory">
      <header className="directory-banner">
        <div className="dashboard-heading">
          <span className="dashboard-heading-icon"><UsersRound /></span>
          <div><h1>Users</h1><p>Everyone with access to this workspace</p></div>
        </div>
        <button className="button primary" onClick={() => open()}><UserPlus />Add User</button>
      </header>
      <section className="panel">
        <div className="member-tools">
          <label><Search /><input type="search" aria-label="Search users" placeholder="Search by name or email" value={search}
            onChange={e => {setSearch(e.target.value); setPage(0)}} /></label>
          <select aria-label="Filter by role" value={role} onChange={e => {setRole(e.target.value); setPage(0)}}>
            <option value="">All roles</option><option>Admin</option><option>Staff</option>
          </select>
        </div>
        <table aria-label="Users">
          <thead><tr><th>User</th><th>Role</th><th>Date added</th><th>Actions</th></tr></thead>
          <tbody>{matches.slice(start,start+size).map(m => <tr key={m.id}>
            <td><div className="identity"><span className={'avatar tone'+m.id%5}>{m.name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span>
              <div><strong>{m.name}</strong><small>{m.email}</small></div></div></td>
            <td><span className={'role-tag '+m.role}>{m.role === 'Admin' ? <ShieldPlus /> : <UserRound />}{m.role}</span></td>
            <td>{m.date}<small>{m.time}</small></td>
            <td><div className="member-actions">
              <button onClick={() => open(m)}><Pencil />Edit</button>
              {m.id !== 1 && <button className="remove" onClick={() => open(m,true)}><Trash2 />Delete</button>}
            </div></td>
          </tr>)}</tbody>
        </table>
        {!matches.length && <div className="no-members">No matching users. <button onClick={reset}>Clear filters</button></div>}
        <div className="member-footer">
          <span aria-live="polite">Showing {matches.length ? start+1 : 0} to {Math.min(start+size,matches.length)} of {matches.length}</span>
          <div><button disabled={!page} onClick={() => setPage(page-1)}><ChevronLeft />Prev</button>
            <b>{page+1}</b><button disabled={start+size>=matches.length} onClick={() => setPage(page+1)}>Next<ChevronRight /></button></div>
          <strong>Total: {members.length} Users</strong>
        </div>
      </section>
      <dialog ref={dialog} className={'member-modal' + (deleting ? '' : ' member-editor')} onClose={e => e.currentTarget.querySelector('form')?.reset()} aria-labelledby="member-title">
        <form key={String(selected?.id)+deleting} onSubmit={e => {
          e.preventDefault()
          if (deleting && selected) {
            setToast({ action: 'deleted', name: selected.name })
            setMembers(members.filter(m=>m.id!==selected?.id))
            if (page && matches.length===start+1) setPage(page-1)
          } else {
            const data = new FormData(e.currentTarget)
            const fields = {name:String(data.get('name')).trim(),email:String(data.get('email')),role:String(data.get('role'))}
            setToast({ action: selected ? 'updated' : 'added', name: fields.name })
            const now = new Date()
            if (selected) setMembers(members.map(m=>m===selected ? {...m,...fields} : m))
            else setMembers([{...fields,id:Date.now(),date:now.toLocaleDateString('en-GB'),time:now.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})},...members])
            reset()
          }
          dialog.current?.close()

        }}>
          {deleting ? <>
            <h2 id="member-title">Delete user?</h2>
            <p>Remove {selected?.name} ({selected?.email}) from the demo?</p>
          </> : <>
            <header className="editor-heading">
              <span>{selected ? <SquarePen /> : <UserPlus />}</span>
              <div>
                <h2 id="member-title">{selected ? 'Edit User' : 'Add User'}</h2>
                <p>{selected ? 'Update user details and role' : 'Create a new user in this workspace'}</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}><X /></button>
            </header>
            <label><UserRound />Name<input name="name" placeholder="Enter full name" required pattern=".*\S.*" defaultValue={selected?.name}/></label>
            <label><Mail />Email<input type="email" name="email" placeholder="Enter email address" required defaultValue={selected?.email}/></label>
            <label><ShieldCheck />Role<select name="role" defaultValue={selected?.role ?? 'Staff'}><option>Admin</option><option>Staff</option></select><ChevronDown className="role-arrow" /></label>
          </>}
          <p className="editor-note">{!deleting && <Info />}Demo changes reset when you leave this page.</p>
          <div className={deleting ? 'member-actions' : 'editor-actions'}>
            <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
            <button className={'button '+(deleting?'danger':'primary')}>
              {deleting ? 'Delete' : selected ? <><Check />Save changes</> : <><UserPlus />Add User</>}
            </button>
          </div>
        </form>
      </dialog>
      <div role="status" aria-atomic="true">
        <AnimatePresence>
          {toast && <motion.div className="member-toast" data-action={toast.action}
            initial={{ opacity: 0, x: reducedMotion ? 0 : 44 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
            exit={{ opacity: 0, x: reducedMotion ? 0 : 24, pointerEvents: 'none',
              transition: { duration: reducedMotion ? 0 : 0.22, ease: 'easeIn' } }}
          >
            <span className="toast-icon">
              {toast.action === 'added' ? <UserPlus /> : toast.action === 'updated' ? <SquarePen /> : <Trash2 />}
            </span>
            <div><strong>User {toast.action} successfully</strong><p>{toast.name}</p></div>
            <button type="button" aria-label="Dismiss notification" onClick={() => setToast(undefined)}><X /></button>
          </motion.div>}
        </AnimatePresence>
      </div>
    </main>
}
