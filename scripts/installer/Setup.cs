using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;
using System.Drawing;
using System.Diagnostics;
using Microsoft.Win32;

namespace Portolan.Setup
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new InstallerForm(args));
        }
    }

    public class InstallerForm : Form
    {
        private ProgressBar progressBar;
        private Label statusLabel;
        private Button cancelButton;
        private bool isFinished = false;

        public InstallerForm(string[] args)
        {
            this.Text = "Portolan Desktop Setup";
            this.Size = new Size(500, 230);
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.MaximizeBox = false;
            this.MinimizeBox = false;

            Label titleLabel = new Label()
            {
                Text = "Installing Portolan Desktop v0.0.1",
                Font = new Font("Segoe UI", 12, FontStyle.Bold),
                Location = new Point(24, 20),
                AutoSize = true
            };
            this.Controls.Add(titleLabel);

            statusLabel = new Label()
            {
                Text = "Preparing installation...",
                Font = new Font("Segoe UI", 9),
                Location = new Point(24, 55),
                Size = new Size(435, 25)
            };
            this.Controls.Add(statusLabel);

            progressBar = new ProgressBar()
            {
                Location = new Point(24, 85),
                Size = new Size(435, 25),
                Style = ProgressBarStyle.Marquee,
                MarqueeAnimationSpeed = 30
            };
            this.Controls.Add(progressBar);

            cancelButton = new Button()
            {
                Text = "Cancel",
                Location = new Point(360, 135),
                Size = new Size(100, 32),
                Font = new Font("Segoe UI", 9)
            };
            cancelButton.Click += (s, e) => {
                if (!isFinished)
                {
                    var r = MessageBox.Show(this, "Are you sure you want to cancel the installation?", "Portolan Setup", MessageBoxButtons.YesNo, MessageBoxIcon.Question);
                    if (r == DialogResult.Yes) Environment.Exit(0);
                }
                else
                {
                    this.Close();
                }
            };
            this.Controls.Add(cancelButton);

            this.Shown += (s, e) => StartInstall();
        }

        private void StartInstall()
        {
            System.Threading.ThreadPool.QueueUserWorkItem((_) =>
            {
                try
                {
                    string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                    string targetDir = Path.Combine(localAppData, "Programs", "Portolan");

                    // 1. Terminate running Portolan if active
                    foreach (var p in Process.GetProcessesByName("Portolan"))
                    {
                        try { p.Kill(); p.WaitForExit(3000); } catch { }
                    }

                    this.Invoke((MethodInvoker)(() => statusLabel.Text = "Extracting application binaries..."));

                    if (!Directory.Exists(targetDir))
                    {
                        Directory.CreateDirectory(targetDir);
                    }

                    // Extract embedded ZIP resource
                    var assembly = Assembly.GetExecutingAssembly();
                    string resourceName = "PortolanPayload.zip";
                    using (Stream stream = assembly.GetManifestResourceStream(resourceName))
                    {
                        if (stream == null)
                        {
                            throw new Exception("Embedded payload resource 'PortolanPayload.zip' not found.");
                        }

                        string fullTargetDir = Path.GetFullPath(targetDir).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;

                        using (ZipArchive archive = new ZipArchive(stream, ZipArchiveMode.Read))
                        {
                            int total = archive.Entries.Count;
                            int count = 0;
                            foreach (var entry in archive.Entries)
                            {
                                count++;
                                string entryPath = entry.FullName.Replace('/', '\\');
                                if (entryPath.StartsWith("portolan-desktop-win32-x64\\", StringComparison.OrdinalIgnoreCase))
                                {
                                    entryPath = entryPath.Substring("portolan-desktop-win32-x64\\".Length);
                                }
                                if (string.IsNullOrEmpty(entryPath)) continue;

                                if (Path.IsPathRooted(entryPath))
                                {
                                    throw new InvalidOperationException("Zip-Slip rooted archive entry rejected: " + entry.FullName);
                                }

                                string destPath = Path.GetFullPath(Path.Combine(targetDir, entryPath));
                                if (!destPath.StartsWith(fullTargetDir, StringComparison.OrdinalIgnoreCase))
                                {
                                    throw new InvalidOperationException("Zip-Slip path traversal detected in archive entry: " + entry.FullName);
                                }

                                if (entryPath.EndsWith("\\") || entry.Name == "")
                                {
                                    Directory.CreateDirectory(destPath);
                                }
                                else
                                {
                                    string dir = Path.GetDirectoryName(destPath);
                                    if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                                    entry.ExtractToFile(destPath, true);
                                }

                                if (count % 8 == 0 || count == total)
                                {
                                    int progressPct = (count * 100) / total;
                                    this.Invoke((MethodInvoker)(() =>
                                    {
                                        statusLabel.Text = string.Format("Extracting: {0} ({1}%)", entry.Name, progressPct);
                                    }));
                                }
                            }
                        }
                    }

                    this.Invoke((MethodInvoker)(() => statusLabel.Text = "Configuring shortcuts and registration..."));

                    string exePath = Path.Combine(targetDir, "Portolan.exe");
                    string desktopPath = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                    string startMenuPath = Environment.GetFolderPath(Environment.SpecialFolder.Programs);

                    CreateShortcut(Path.Combine(desktopPath, "Portolan.lnk"), exePath, targetDir, "Portolan — A map for navigating what you know");
                    CreateShortcut(Path.Combine(startMenuPath, "Portolan.lnk"), exePath, targetDir, "Portolan — A map for navigating what you know");

                    // Write hardened manifest-allowlist PowerShell uninstaller & cmd wrapper
                    string uninstallerPs1 = Path.Combine(targetDir, "Uninstall-Portolan.ps1");
                    File.WriteAllText(uninstallerPs1,
                        "$ErrorActionPreference = 'Stop'\r\n" +
                        "$ScriptDir = [System.IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\\')\r\n" +
                        "$AppDataPortolan = [System.IO.Path]::GetFullPath((Join-Path $env:APPDATA 'portolan')).TrimEnd('\\')\r\n" +
                        "$AppDataGravitas = [System.IO.Path]::GetFullPath((Join-Path $env:APPDATA 'gravitas')).TrimEnd('\\')\r\n" +
                        "$WindowsDir = [System.IO.Path]::GetFullPath($env:SystemRoot).TrimEnd('\\')\r\n" +
                        "$pathRoot = [System.IO.Path]::GetPathRoot($ScriptDir)\r\n" +
                        "if ($pathRoot -eq $ScriptDir -or $ScriptDir -eq '\\' -or $ScriptDir.StartsWith($AppDataPortolan, [System.StringComparison]::OrdinalIgnoreCase) -or $ScriptDir.StartsWith($AppDataGravitas, [System.StringComparison]::OrdinalIgnoreCase) -or $ScriptDir.StartsWith($WindowsDir, [System.StringComparison]::OrdinalIgnoreCase)) {\r\n" +
                        "    Write-Error \"Uninstall refused: protected path ($ScriptDir).\"\r\n" +
                        "    exit 1\r\n" +
                        "}\r\n" +
                        "$targetItem = Get-Item -LiteralPath $ScriptDir -Force\r\n" +
                        "if ($targetItem.Attributes.HasFlag([System.IO.FileAttributes]::ReparsePoint)) {\r\n" +
                        "    Write-Error \"Uninstall refused: reparse point ($ScriptDir).\"\r\n" +
                        "    exit 1\r\n" +
                        "}\r\n" +
                        "Get-Process -Name 'Portolan' -ErrorAction SilentlyContinue | ForEach-Object {\r\n" +
                        "    try {\r\n" +
                        "        if ($_.MainModule.FileName.StartsWith($ScriptDir + '\\', [System.StringComparison]::OrdinalIgnoreCase)) {\r\n" +
                        "            Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue\r\n" +
                        "            $_.WaitForExit(3000) | Out-Null\r\n" +
                        "        }\r\n" +
                        "    } catch {}\r\n" +
                        "}\r\n" +
                        "Start-Sleep -Milliseconds 500\r\n" +
                        "$DesktopPath = [System.Environment]::GetFolderPath([System.Environment+SpecialFolder]::Desktop)\r\n" +
                        "$StartMenuPath = [System.Environment]::GetFolderPath([System.Environment+SpecialFolder]::Programs)\r\n" +
                        "Remove-Item -LiteralPath (Join-Path $DesktopPath 'Portolan.lnk') -Force -ErrorAction SilentlyContinue\r\n" +
                        "Remove-Item -LiteralPath (Join-Path $StartMenuPath 'Portolan.lnk') -Force -ErrorAction SilentlyContinue\r\n" +
                        "reg delete 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Portolan' /f 2>$null | Out-Null\r\n" +
                        "$prefix = $ScriptDir + '\\'\r\n" +
                        "$invPath = Join-Path $ScriptDir 'resources\\app\\payload-inventory.json'\r\n" +
                        "$ownedDirs = New-Object System.Collections.Generic.HashSet[string]([System.StringComparer]::OrdinalIgnoreCase)\r\n" +
                        "if (Test-Path -LiteralPath $invPath -PathType Leaf) {\r\n" +
                        "    $inv = Get-Content -LiteralPath $invPath -Raw | ConvertFrom-Json\r\n" +
                        "    foreach ($entry in $inv.files) {\r\n" +
                        "        $rel = $entry.path.Replace('/', '\\')\r\n" +
                        "        if ($rel.Contains('..') -or $rel.Contains(':') -or $rel.StartsWith('\\') -or [string]::IsNullOrWhiteSpace($rel)) { continue }\r\n" +
                        "        $full = [System.IO.Path]::GetFullPath((Join-Path $ScriptDir $rel))\r\n" +
                        "        if (-not $full.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) { continue }\r\n" +
                        "        if (Test-Path -LiteralPath $full -PathType Leaf) {\r\n" +
                        "            $item = Get-Item -LiteralPath $full -Force\r\n" +
                        "            if (-not $item.Attributes.HasFlag([System.IO.FileAttributes]::ReparsePoint)) {\r\n" +
                        "                Remove-Item -LiteralPath $full -Force -ErrorAction SilentlyContinue\r\n" +
                        "            }\r\n" +
                        "        }\r\n" +
                        "        $dir = [System.IO.Path]::GetDirectoryName($full)\r\n" +
                        "        while ($dir -and $dir.Length -gt $ScriptDir.Length -and $dir.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {\r\n" +
                        "            [void]$ownedDirs.Add($dir)\r\n" +
                        "            $dir = [System.IO.Path]::GetDirectoryName($dir)\r\n" +
                        "        }\r\n" +
                        "    }\r\n" +
                        "    Remove-Item -LiteralPath $invPath -Force -ErrorAction SilentlyContinue\r\n" +
                        "}\r\n" +
                        "Remove-Item -LiteralPath (Join-Path $ScriptDir 'Uninstall.cmd') -Force -ErrorAction SilentlyContinue\r\n" +
                        "foreach ($d in ($ownedDirs | Sort-Object Length -Descending)) {\r\n" +
                        "    if ((Test-Path -LiteralPath $d -PathType Container) -and (Get-ChildItem -LiteralPath $d -Force).Count -eq 0) {\r\n" +
                        "        Remove-Item -LiteralPath $d -Force -ErrorAction SilentlyContinue\r\n" +
                        "    }\r\n" +
                        "}\r\n" +
                        "Remove-Item -LiteralPath (Join-Path $ScriptDir 'Uninstall-Portolan.ps1') -Force -ErrorAction SilentlyContinue\r\n" +
                        "if ((Get-ChildItem -LiteralPath $ScriptDir -Force).Count -eq 0) {\r\n" +
                        "    Remove-Item -LiteralPath $ScriptDir -Force -ErrorAction SilentlyContinue\r\n" +
                        "}\r\n" +
                        "Write-Host 'Portolan binaries removed. Personal workspace data in %APPDATA%\\portolan has been preserved.'\r\n"
                    );

                    string uninstallerCmd = Path.Combine(targetDir, "Uninstall.cmd");
                    File.WriteAllText(uninstallerCmd,
                        "@echo off\r\n" +
                        "powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"%~dp0Uninstall-Portolan.ps1\" %*\r\n"
                    );

                    // Register in Windows Add/Remove Programs (Registry HKCU)
                    try
                    {
                        using (RegistryKey key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\Portolan"))
                        {
                            if (key != null)
                            {
                                key.SetValue("DisplayName", "Portolan Desktop");
                                key.SetValue("DisplayVersion", "0.0.1");
                                key.SetValue("Publisher", "Portolan Team");
                                key.SetValue("InstallLocation", targetDir);
                                key.SetValue("DisplayIcon", exePath + ",0");
                                key.SetValue("UninstallString", "\"" + uninstallerCmd + "\"");
                                key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                                key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                            }
                        }
                    }
                    catch { }

                    this.Invoke((MethodInvoker)(() =>
                    {
                        progressBar.Style = ProgressBarStyle.Blocks;
                        progressBar.Value = 100;
                        statusLabel.Text = "Installation complete!";
                        cancelButton.Text = "Finish";
                        isFinished = true;

                        DialogResult res = MessageBox.Show(this, "Portolan Desktop v0.0.1 has been installed successfully!\n\nWould you like to launch Portolan now?", "Portolan Setup", MessageBoxButtons.YesNo, MessageBoxIcon.Information);
                        if (res == DialogResult.Yes)
                        {
                            Process.Start(new ProcessStartInfo(exePath) { WorkingDirectory = targetDir });
                        }
                        this.Close();
                    }));
                }
                catch (Exception ex)
                {
                    this.Invoke((MethodInvoker)(() =>
                    {
                        MessageBox.Show(this, "Installation failed: " + ex.Message, "Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
                        this.Close();
                    }));
                }
            });
        }

        private static void CreateShortcut(string shortcutPath, string targetPath, string workingDir, string description)
        {
            try
            {
                Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                if (shellType == null) return;
                dynamic shell = Activator.CreateInstance(shellType);
                dynamic shortcut = shell.CreateShortcut(shortcutPath);
                shortcut.TargetPath = targetPath;
                shortcut.WorkingDirectory = workingDir;
                shortcut.Description = description;
                shortcut.Save();
            }
            catch { }
        }
    }
}
