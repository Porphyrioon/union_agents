import urllib.request, json
task = {"title":"Phase2 E2E wuying-01","task_type":"feature-implementation","priority":50,"required_capabilities":{"agent":"reasonix"},"acceptance_check":{"type":"command","command":["python","-c","print(1)"],"expected_exit_code":0},"payload":{"instruction":"Create wuying_test.txt in workspace with content Phase2-E2E-OK. Verify it exists.","max_turns":5}}
req = urllib.request.Request("http://***REMOVED***:8000/tasks",data=json.dumps(task).encode(),headers={"Content-Type":"application/json"},method="POST")
resp = json.loads(urllib.request.urlopen(req,timeout=10).read())
print(json.dumps({"id":resp["id"],"status":resp["status"]}))
