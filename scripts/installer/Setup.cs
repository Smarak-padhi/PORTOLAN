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

                                string destPath = Path.Combine(targetDir, entryPath);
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

                    // Write standalone uninstaller command
                    string uninstallerCmd = Path.Combine(targetDir, "Uninstall.cmd");
                    File.WriteAllText(uninstallerCmd,
                        "@echo off\r\n" +
                        "echo ===================================================\r\n" +
                        "echo          Portolan Desktop Uninstaller\r\n" +
                        "echo ===================================================\r\n" +
                        "echo Closing running Portolan instances...\r\n" +
                        "taskkill /f /im Portolan.exe 2>nul\r\n" +
                        "echo Removing shortcuts...\r\n" +
                        "del /f /q \"" + Path.Combine(desktopPath, "Portolan.lnk") + "\" 2>nul\r\n" +
                        "del /f /q \"" + Path.Combine(startMenuPath, "Portolan.lnk") + "\" 2>nul\r\n" +
                        "echo Removing Add/Remove Programs entry...\r\n" +
                        "reg delete \"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Portolan\" /f 2>nul\r\n" +
                        "timeout /t 1 /nobreak >nul\r\n" +
                        "echo Removing binaries from: " + targetDir + "...\r\n" +
                        "rd /s /q \"" + targetDir + "\" 2>nul\r\n" +
                        "echo.\r\n" +
                        "echo Portolan binaries removed successfully.\r\n" +
                        "echo Personal workspace data in %APPDATA%\\portolan has been preserved.\r\n" +
                        "pause\r\n"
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
