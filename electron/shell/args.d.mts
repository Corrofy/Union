export declare const HELP: string
export declare function shellArgs(argv?: string[], cwd?: string, packaged?: boolean): {
  config: string | null
  help: boolean
  version: boolean
  verbose: boolean
  error: string | null
}
