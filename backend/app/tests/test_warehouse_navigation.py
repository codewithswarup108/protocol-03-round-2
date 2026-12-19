import json
from pathlib import Path
import shutil
import subprocess
from types import SimpleNamespace

import pytest
from app.models import RobotProfile, Zone
from app.seed import DEMO_PROJECTS, DEMO_ROBOTS
from app.services import warehouse_navigation as warehouse


def test_warehouse_default_routes_and_verification():
    zones=[Zone(**z) for z in DEMO_PROJECTS[1]['zones']]
    robot=RobotProfile(**next(r for r in DEMO_ROBOTS if r['id']=='cargomax-amr'))
    project=SimpleNamespace(id='warehouse-zone-a')
    scene, plan=warehouse.snapshot(project,zones,robot,'available')
    assert scene['template']=='warehouse-zone-a'
    assert plan['primary']['status']=='BLOCKER'
    assert plan['alternate']['status']=='PASS'
    assert plan['arrived'] and plan['used_alternate']
    assert plan['checks']['D4']['status']=='BLOCKER'
    _, unknown=warehouse.snapshot(project,zones,robot,'project')
    assert not unknown['arrived']
    assert unknown['checks']['W2']['status']=='UNKNOWN'
    if shutil.which('node'):
        script="""
          import {validatePlayback} from './src/utils/spatialNavigation.js';
          let input=''; for await (const chunk of process.stdin) input+=chunk;
          const {scene,plan}=JSON.parse(input);
          const result=validatePlayback(scene,plan);
          if(result.status!=='VALID') throw Error(result.reason);
        """
        subprocess.run(['node','--input-type=module','-e',script],input=json.dumps({'scene':scene,'plan':plan}),
                       text=True,check=True,timeout=15,cwd=Path(__file__).resolve().parents[3])


def test_missing_warehouse_measurements_do_not_pass():
    zones=[Zone(**z) for z in DEMO_PROJECTS[1]['zones'] if z['code']!='A2']
    robot=RobotProfile(**next(r for r in DEMO_ROBOTS if r['id']=='cargomax-amr'))
    _,plan=warehouse.snapshot(SimpleNamespace(id='warehouse-zone-a'),zones,robot,'available')
    assert plan['checks']['A2']['status']=='UNKNOWN'
    assert not plan['arrived']
