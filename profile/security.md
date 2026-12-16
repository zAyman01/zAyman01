<details>
<summary><b>SQL injection</b>: the search box that reads your whole users table</summary>

```diff
- const sql = `SELECT * FROM users WHERE name LIKE '%${req.query.q}%'`
- await db.query(sql)
+ await db.query('SELECT * FROM users WHERE name LIKE $1', [`%${req.query.q}%`])
```

Send `' OR 1=1 --` and the first version returns every row. In the second, the input is only ever a value.

</details>

<details>
<summary><b>Path traversal</b>: the download link that serves <code>/etc/passwd</code></summary>

```diff
- const file = path.join(__dirname, 'public', req.query.filename)
+ const root = path.resolve('public')
+ const file = path.resolve(root, String(req.query.filename))
+ if (!file.startsWith(root + path.sep)) return res.sendStatus(403)
```

`path.join` happily walks up through `../../`. Resolve the path first, then check it is still inside the folder.

</details>

<details>
<summary><b>Command injection</b>: an API that is really a shell</summary>

```diff
- execSync(req.body.cmd)
+ const allowed = new Map([['uptime', ['uptime']], ['disk', ['df', '-h']]])
+ const command = allowed.get(req.body.name)
+ if (!command) return res.sendStatus(400)
+ execFileSync(command[0], command.slice(1))
```

The client picks a name from a list. It never gets to write the command.

</details>

<details>
<summary><b>Weak hashing</b>: MD5 passwords</summary>

```diff
- crypto.createHash('md5').update(password).digest('hex')
+ const salt = crypto.randomBytes(16)
+ const hash = crypto.scryptSync(password, salt, 64)
```

MD5 is fast, which is exactly what someone guessing passwords wants. scrypt is slow and the salt makes every hash different.

</details>
