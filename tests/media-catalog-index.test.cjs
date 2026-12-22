const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(
  path.join(__dirname,'../src/media/controller-catalog.js'),
  'utf8'
);
const start=source.indexOf('  function createMediaCatalogIndex(');
const end=source.indexOf('  const mediaCatalogIndex=',start);
assert.ok(start>=0&&end>start,'catalog indexing helpers must remain independently testable');
const helpers=vm.runInNewContext(
  source.slice(start,end)+'\n({createMediaCatalogIndex,createMediaCatalogIndexCache})'
);

function fixtures(){
  const files=[
    {name:'track10.mp3',kind:'audio'},
    {name:'poster.png',kind:'image'},
    {name:'track2.mp3',kind:'audio'},
    {name:'movie.mp4',kind:'video'},
    {name:'dual.webm',kind:'audio-video'}
  ];
  const metadata=new Map([
    [files[0],{alias:'Track 10',tags:['one']}],
    [files[1],{alias:'Poster'}],
    [files[2],{alias:'Track 2'}],
    [files[3],{alias:'Movie'}],
    [files[4],{alias:'Dual'}]
  ]);
  return {files,metadata};
}

test('media catalog index classifies once and preserves source indices',()=>{
  const {files,metadata}=fixtures();
  let metadataLookups=0,audioChecks=0,imageChecks=0,videoChecks=0;
  const index=helpers.createMediaCatalogIndex(
    files,
    file=>{audioChecks++;return file.kind==='audio'||file.kind==='audio-video';},
    file=>{imageChecks++;return file.kind==='image';},
    file=>{videoChecks++;return file.kind==='video'||file.kind==='audio-video';},
    file=>{metadataLookups++;return metadata.get(file)||{};},
    new Intl.Collator('en',{numeric:true,sensitivity:'base'})
  );
  assert.deepEqual(Array.from(index.audio,file=>file.name),['Dual','Track 2','Track 10']);
  assert.deepEqual(Array.from(index.image,file=>file.name),['Poster']);
  assert.deepEqual(Array.from(index.video,file=>file.name),['Dual','Movie']);
  assert.deepEqual(Array.from(index.audio,file=>file.index),[4,2,0]);
  assert.equal(metadataLookups,files.length);
  assert.equal(audioChecks,files.length);
  assert.equal(imageChecks,files.length);
  assert.equal(videoChecks,files.length);
  assert.equal(index.image[0].meta,metadata.get(files[1]));
});

test('catalog index cache reuses unchanged library and metadata revisions',()=>{
  const {files,metadata}=fixtures();
  const cache=helpers.createMediaCatalogIndexCache();
  let builds=0;
  const args=[
    file=>{builds++;return file.kind==='audio';},
    file=>file.kind==='image',
    file=>file.kind==='video',
    file=>metadata.get(file)||{},
    new Intl.Collator('en',{numeric:true,sensitivity:'base'})
  ];
  const first=cache(files,0,...args);
  const second=cache(files,0,...args);
  assert.equal(second,first);
  assert.equal(builds,files.length);

  const changedMetadata=cache(files,1,...args);
  assert.notEqual(changedMetadata,first);
  assert.equal(builds,files.length*2);

  const replacedFiles=[...files];
  const changedFiles=cache(replacedFiles,1,...args);
  assert.notEqual(changedFiles,changedMetadata);
  assert.equal(builds,files.length*3);
});

test('catalog index cache retains the last index only',()=>{
  const {files,metadata}=fixtures();
  const cache=helpers.createMediaCatalogIndexCache();
  const predicate=()=>false;
  const collator=new Intl.Collator('en');
  const get=revision=>cache(files,revision,predicate,predicate,predicate,file=>metadata.get(file)||{},collator);
  const first=get(1);
  const second=get(2);
  const third=get(3);
  assert.notEqual(first,second);
  assert.notEqual(second,third);
});
