export type Flag = {
  name: string
  arg?: string
  short?: string
  detail: string
}
export declare const FLAGS: readonly Flag[]
export declare const HELP: string
export declare function isElectronSwitch(name: string): boolean
