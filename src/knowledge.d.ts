export interface KnowledgeObject{id:string;bytes:Uint8Array;}
export interface KnowledgeFile{name:string;bytes:Uint8Array;}
export interface KnowledgeResult{id:string;manifest:Uint8Array;addedBytes:number;addedObjects:number;}
export declare class KnowledgeStore{
 constructor(options?:{maxBytes?:number});readonly head:string|null;readonly version:number|null;
 readonly stats:{objects:number;bytes:number;head:string|null;version:number|null};
 manifest():Uint8Array|null;missing(manifest:Uint8Array):string[];exportObjects(ids:string[]):KnowledgeObject[];
 publish(files:KnowledgeFile[],options?:{expectedHead?:string|null}):Promise<KnowledgeResult>;
 importSnapshot(manifest:Uint8Array,objects:KnowledgeObject[],options?:{expectedHead?:string|null;expectedId?:string}):Promise<KnowledgeResult>;
 read(name:string):Uint8Array;
}
export declare const KNOWLEDGE_LIMITS:Readonly<{chunkBytes:number;maxSnapshotBytes:number;maxObjects:number;maxManifestBytes:number}>;
