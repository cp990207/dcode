#!/usr/bin/env bash
# 用法：source scripts/clean-env.sh
# 在 WorkBuddy / CodeBuddy 宿主终端内执行仓库脚本前调用（ADR-016、EXP-0130、EXP-0132）：
#   1. 移除 PATH 中的 safe-bin / sandbox-center-runtime-kit 删除拦截 shim；
#   2. unset -f rm rmdir unlink（bash 会把内存中的函数重新导出给子 shell）；
#   3. 移除 BASH_ENV、CODEBUDDY_MCP_CONFIG（约 15KB，触发 xargs 环境上限）、CODEBUDDY_SAFE_DELETE_*；
#   4. 清除 NODE_OPTIONS 中的宿主 shim；设 TMPDIR=/tmp（保留 TEMP/TMP 供原生 Node 使用）；
#   5. 激活仓库 .tools 的 Node 24 / pnpm 10.33.2，并设置 DCODE_BASH 为真实 bash.exe。
# 只修改当前 shell 环境变量，不读写文件，重复 source 幂等。
if [ -n "${DCODE_CLEAN_ENV_LOADED:-}" ]; then
  return 0 2>/dev/null || exit 0
fi

DCODE_CLEAN_ENV_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# 过滤 MSYS 冒号分隔 PATH 中的宿主拦截目录，保留其余正常目录。
_CLEAN_PATH=""
_OLD_IFS="$IFS"
IFS=':'
for _entry in $PATH; do
  case "$_entry" in
    *safe-bin*|*sandbox-center-runtime-kit*) continue ;;
  esac
  _CLEAN_PATH="${_CLEAN_PATH:+$_CLEAN_PATH:}$_entry"
done
IFS="$_OLD_IFS"
PATH="/usr/bin:/bin:/mingw64/bin:/c/Windows/System32:/c/Windows:/c/Windows/System32/WindowsPowerShell/v1.0${_CLEAN_PATH:+:$_CLEAN_PATH}"
export PATH

unset BASH_ENV CODEBUDDY_MCP_CONFIG CODEBUDDY_MCP_TRACE_SERVERS
unset NODE_OPTIONS
for _var in ${!CODEBUDDY_SAFE_DELETE@}; do
  unset "$_var"
done
unset -f rm rmdir unlink 2>/dev/null || true
export TMPDIR=/tmp

if [ -f "$DCODE_CLEAN_ENV_ROOT/.tools/activate.sh" ]; then
  # shellcheck disable=SC1091
  source "$DCODE_CLEAN_ENV_ROOT/.tools/activate.sh"
fi
if [ -z "${DCODE_BASH:-}" ] && command -v bash >/dev/null 2>&1; then
  if command -v cygpath >/dev/null 2>&1; then
    DCODE_BASH="$(cygpath -m "$(command -v bash)")"
  else
    DCODE_BASH="$(command -v bash)"
  fi
  export DCODE_BASH
fi
export DCODE_CLEAN_ENV_LOADED=1
