import {readFileSync} from 'node:fs';
import {writeArtifact} from '../write-movement-file.mjs';
import {verifiedStudy} from './verify.mjs';
import {bodies} from '../../web/dist/morphology.js';
import {intentions} from '../../web/dist/hand-intent.js';
import {distribution} from '../../web/dist/mobile-performance.js';

const source=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const {data,summary,base,validation,reduction,worseSlip,gain,hands,mobile,transfer}=verifiedStudy();
const results={bodies,intentions,summary,base,validation,reduction,worseSlip,gain,hands,mobile,transfer,
  comparisons:{reference:data.reference,...data.bodies},
  development:data.model.scores,pairs:data.validation};
const json=JSON.stringify(results).replaceAll('<','\\u003c');
const report=source('report.html')
  .replace('/*STYLE*/',()=>source('report.css'))
  .replace('/*DATA*/',()=>json)
  .replace('/*APPLICATION*/',()=>distribution.toString()+'\n'+source('report.js'));
writeArtifact(process.argv[2]??'outputs/p2.html',report);
