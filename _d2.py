import paramiko, tarfile, os
PW = 'Turan800516$'
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('111.228.42.18', username='root', password=PW, timeout=10, look_for_keys=False, allow_agent=False)
tar_path = 'D:/UnionAgents/canvas-dist.tar.gz'
with tarfile.open(tar_path, 'w:gz') as tar: tar.add('D:/UnionAgents/canvas/dist', arcname='dist')
sftp = c.open_sftp(); sftp.put(tar_path, '/tmp/canvas-dist.tar.gz'); sftp.close()
os.unlink(tar_path)
stdin, stdout, stderr = c.exec_command('rm -rf /var/www/canvas/* && cd /var/www/canvas && tar -xzf /tmp/canvas-dist.tar.gz --strip-components=1 && rm /tmp/canvas-dist.tar.gz && echo ok', timeout=10)
print(stdout.read().decode().strip()); c.close()
