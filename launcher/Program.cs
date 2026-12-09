using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace PBKuryoLauncher
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            // Force TLS 1.2 on Windows 7/10/11 (.NET Framework 4.x)
            ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072;
            ServicePointManager.Expect100Continue = false;

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new LauncherForm());
        }
    }

    public sealed class LauncherForm : Form
    {
        private readonly string _baseDir;
        private readonly string _apiBaseUrl;
        private string _registerUrl = "https://pointblank-kuryo.vercel.app/register";
        private string _forgotUrl = "https://pointblank-kuryo.vercel.app/forgot-password";

        private PictureBox _banner;
        private Label _statusBadge;
        private TextBox _txtUsername;
        private TextBox _txtPassword;
        private CheckBox _chkShowPassword;
        private CheckBox _chkRememberUser;
        private Button _btnPlay;
        private Label _lblFeedback;
        private LinkLabel _lnkRegister;
        private LinkLabel _lnkForgot;
        private LinkLabel _lnkConfig;

        public LauncherForm()
        {
            _baseDir = AppDomain.CurrentDomain.BaseDirectory;
            _apiBaseUrl = LoadApiBaseUrl(Path.Combine(_baseDir, "launcher.config.ini"));

            InitializeUi();
            LoadSavedUsername();
            CheckServerStatusAsync();
        }

        private static string LoadApiBaseUrl(string configPath)
        {
            string fallback = "https://35-198-36-35.sslip.io/api";
            try
            {
                if (!File.Exists(configPath))
                {
                    return fallback;
                }
                string[] lines = File.ReadAllLines(configPath, Encoding.UTF8);
                foreach (string rawLine in lines)
                {
                    string line = rawLine.Trim();
                    if (line.Length == 0 || line.StartsWith(";") || line.StartsWith("#"))
                    {
                        continue;
                    }
                    int eq = line.IndexOf('=');
                    if (eq <= 0)
                    {
                        continue;
                    }
                    string key = line.Substring(0, eq).Trim();
                    string val = line.Substring(eq + 1).Trim();
                    if (string.Equals(key, "ApiBaseUrl", StringComparison.OrdinalIgnoreCase) && val.Length > 0)
                    {
                        return val.TrimEnd('/');
                    }
                }
            }
            catch
            {
                // Keep default fallback
            }
            return fallback;
        }

        private void InitializeUi()
        {
            this.Text = "Point Blank Kuryo — Launcher";
            this.ClientSize = new Size(460, 565);
            this.FormBorderStyle = FormBorderStyle.FixedSingle;
            this.MaximizeBox = false;
            this.StartPosition = FormStartPosition.CenterScreen;
            this.BackColor = Color.FromArgb(13, 17, 26);
            this.ForeColor = Color.FromArgb(243, 244, 246);
            this.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);

            _banner = new PictureBox();
            _banner.Location = new Point(0, 0);
            _banner.Size = new Size(460, 185);
            _banner.SizeMode = PictureBoxSizeMode.Zoom;
            _banner.BackColor = Color.FromArgb(8, 10, 15);
            Image bannerImg = LoadEmbeddedImage("kuryo-bg.jpg");
            if (bannerImg != null)
            {
                _banner.Image = bannerImg;
            }
            this.Controls.Add(_banner);

            Panel accent = new Panel();
            accent.Location = new Point(0, 185);
            accent.Size = new Size(460, 3);
            accent.BackColor = Color.FromArgb(225, 29, 46);
            this.Controls.Add(accent);

            Label lblTitle = new Label();
            lblTitle.Text = "POINT BLANK KURYO";
            lblTitle.Font = new Font("Segoe UI", 13f, FontStyle.Bold);
            lblTitle.ForeColor = Color.White;
            lblTitle.Location = new Point(28, 200);
            lblTitle.Size = new Size(250, 26);
            this.Controls.Add(lblTitle);

            _statusBadge = new Label();
            _statusBadge.Text = "● Verificando...";
            _statusBadge.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            _statusBadge.ForeColor = Color.FromArgb(156, 163, 175);
            _statusBadge.TextAlign = ContentAlignment.MiddleRight;
            _statusBadge.Location = new Point(280, 202);
            _statusBadge.Size = new Size(152, 22);
            this.Controls.Add(_statusBadge);

            Label lblUser = new Label();
            lblUser.Text = "Usuário ou E-mail";
            lblUser.ForeColor = Color.FromArgb(209, 213, 219);
            lblUser.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            lblUser.Location = new Point(28, 242);
            lblUser.Size = new Size(404, 20);
            this.Controls.Add(lblUser);

            _txtUsername = new TextBox();
            _txtUsername.Location = new Point(28, 265);
            _txtUsername.Size = new Size(404, 28);
            _txtUsername.BackColor = Color.FromArgb(22, 27, 40);
            _txtUsername.ForeColor = Color.White;
            _txtUsername.BorderStyle = BorderStyle.FixedSingle;
            _txtUsername.Font = new Font("Segoe UI", 10.5f, FontStyle.Regular);
            this.Controls.Add(_txtUsername);

            Label lblPass = new Label();
            lblPass.Text = "Senha";
            lblPass.ForeColor = Color.FromArgb(209, 213, 219);
            lblPass.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
            lblPass.Location = new Point(28, 306);
            lblPass.Size = new Size(404, 20);
            this.Controls.Add(lblPass);

            _txtPassword = new TextBox();
            _txtPassword.Location = new Point(28, 329);
            _txtPassword.Size = new Size(404, 28);
            _txtPassword.BackColor = Color.FromArgb(22, 27, 40);
            _txtPassword.ForeColor = Color.White;
            _txtPassword.BorderStyle = BorderStyle.FixedSingle;
            _txtPassword.Font = new Font("Segoe UI", 10.5f, FontStyle.Regular);
            _txtPassword.UseSystemPasswordChar = true;
            this.Controls.Add(_txtPassword);

            _chkRememberUser = new CheckBox();
            _chkRememberUser.Text = "Lembrar usuário";
            _chkRememberUser.ForeColor = Color.FromArgb(156, 163, 175);
            _chkRememberUser.Location = new Point(28, 366);
            _chkRememberUser.Size = new Size(160, 22);
            _chkRememberUser.Checked = true;
            this.Controls.Add(_chkRememberUser);

            _chkShowPassword = new CheckBox();
            _chkShowPassword.Text = "Mostrar senha";
            _chkShowPassword.ForeColor = Color.FromArgb(156, 163, 175);
            _chkShowPassword.Location = new Point(312, 366);
            _chkShowPassword.Size = new Size(120, 22);
            _chkShowPassword.CheckedChanged += delegate {
                _txtPassword.UseSystemPasswordChar = !_chkShowPassword.Checked;
            };
            this.Controls.Add(_chkShowPassword);

            _btnPlay = new Button();
            _btnPlay.Text = "ENTRAR E JOGAR";
            _btnPlay.Location = new Point(28, 400);
            _btnPlay.Size = new Size(404, 44);
            _btnPlay.FlatStyle = FlatStyle.Flat;
            _btnPlay.FlatAppearance.BorderSize = 0;
            _btnPlay.BackColor = Color.FromArgb(225, 29, 46);
            _btnPlay.ForeColor = Color.White;
            _btnPlay.Font = new Font("Segoe UI", 11f, FontStyle.Bold);
            _btnPlay.Cursor = Cursors.Hand;
            _btnPlay.Click += delegate { HandleLoginClick(); };
            this.Controls.Add(_btnPlay);
            this.AcceptButton = _btnPlay;

            _lblFeedback = new Label();
            _lblFeedback.Text = "";
            _lblFeedback.ForeColor = Color.FromArgb(251, 113, 133);
            _lblFeedback.Font = new Font("Segoe UI", 9f, FontStyle.Regular);
            _lblFeedback.TextAlign = ContentAlignment.MiddleCenter;
            _lblFeedback.Location = new Point(28, 452);
            _lblFeedback.Size = new Size(404, 46);
            this.Controls.Add(_lblFeedback);

            Panel divider = new Panel();
            divider.Location = new Point(28, 506);
            divider.Size = new Size(404, 1);
            divider.BackColor = Color.FromArgb(38, 44, 58);
            this.Controls.Add(divider);

            _lnkRegister = CreateLink("Criar Conta", new Point(28, 520), 95);
            _lnkRegister.LinkClicked += delegate { OpenUrl(_registerUrl); };
            this.Controls.Add(_lnkRegister);

            _lnkForgot = CreateLink("Trocar / Esqueci Senha", new Point(140, 520), 155);
            _lnkForgot.LinkClicked += delegate { OpenUrl(_forgotUrl); };
            this.Controls.Add(_lnkForgot);

            _lnkConfig = CreateLink("Config. Vídeo", new Point(328, 520), 104);
            _lnkConfig.TextAlign = ContentAlignment.MiddleRight;
            _lnkConfig.LinkClicked += delegate { OpenVideoConfig(); };
            this.Controls.Add(_lnkConfig);
        }

        private static LinkLabel CreateLink(string text, Point location, int width)
        {
            LinkLabel lnk = new LinkLabel();
            lnk.Text = text;
            lnk.Location = location;
            lnk.Size = new Size(width, 22);
            lnk.LinkColor = Color.FromArgb(252, 165, 165);
            lnk.ActiveLinkColor = Color.White;
            lnk.VisitedLinkColor = Color.FromArgb(252, 165, 165);
            lnk.LinkBehavior = LinkBehavior.HoverUnderline;
            return lnk;
        }

        private static Image LoadEmbeddedImage(string resourceName)
        {
            try
            {
                Assembly asm = Assembly.GetExecutingAssembly();
                using (Stream stream = asm.GetManifestResourceStream(resourceName))
                {
                    if (stream != null)
                    {
                        return Image.FromStream(stream);
                    }
                }
            }
            catch
            {
                // Ignore if missing
            }
            return null;
        }

        private string GetSavedUserPath()
        {
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            return Path.Combine(Path.Combine(appData, "PBKuryo"), "last_user.txt");
        }

        private void LoadSavedUsername()
        {
            try
            {
                string path = GetSavedUserPath();
                if (File.Exists(path))
                {
                    string saved = File.ReadAllText(path, Encoding.UTF8).Trim();
                    if (saved.Length > 0)
                    {
                        _txtUsername.Text = saved;
                        this.ActiveControl = _txtPassword;
                    }
                }
            }
            catch
            {
                // Ignore
            }
        }

        private void SaveOrClearUsername(string username)
        {
            try
            {
                string path = GetSavedUserPath();
                if (_chkRememberUser.Checked && username.Length > 0)
                {
                    string dir = Path.GetDirectoryName(path);
                    if (dir != null && !Directory.Exists(dir))
                    {
                        Directory.CreateDirectory(dir);
                    }
                    File.WriteAllText(path, username, Encoding.UTF8);
                }
                else if (File.Exists(path))
                {
                    File.Delete(path);
                }
            }
            catch
            {
                // Ignore
            }
        }

        private void CheckServerStatusAsync()
        {
            ThreadPool.QueueUserWorkItem(delegate {
                try
                {
                    HttpWebRequest req = (HttpWebRequest)WebRequest.Create(_apiBaseUrl + "/launcher/status");
                    req.Method = "GET";
                    req.Timeout = 8000;
                    using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                    using (StreamReader reader = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                    {
                        string json = reader.ReadToEnd();
                        JavaScriptSerializer ser = new JavaScriptSerializer();
                        Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(json);

                        bool online = data != null && data.ContainsKey("online") && Convert.ToBoolean(data["online"]);
                        string regUrl = GetString(data, "registerUrl");
                        string forgotUrl = GetString(data, "forgotPasswordUrl");

                        SafeUiInvoke(delegate {
                            if (regUrl.Length > 0) _registerUrl = regUrl;
                            if (forgotUrl.Length > 0) _forgotUrl = forgotUrl;
                            if (online)
                            {
                                _statusBadge.Text = "● Servidor Online";
                                _statusBadge.ForeColor = Color.FromArgb(34, 197, 94);
                            }
                            else
                            {
                                _statusBadge.Text = "● Servidor Offline";
                                _statusBadge.ForeColor = Color.FromArgb(251, 113, 133);
                            }
                        });
                    }
                }
                catch
                {
                    SafeUiInvoke(delegate {
                        _statusBadge.Text = "● Servidor Offline";
                        _statusBadge.ForeColor = Color.FromArgb(251, 113, 133);
                    });
                }
            });
        }

        private void HandleLoginClick()
        {
            string username = _txtUsername.Text.Trim();
            string password = _txtPassword.Text;

            if (username.Length == 0 || password.Length == 0)
            {
                SetFeedback("Preencha seu usuário (ou e-mail) e senha.", true);
                return;
            }

            SetBusy(true, "Autenticando...");

            ThreadPool.QueueUserWorkItem(delegate {
                try
                {
                    JavaScriptSerializer ser = new JavaScriptSerializer();
                    Dictionary<string, string> bodyMap = new Dictionary<string, string>();
                    bodyMap["username"] = username;
                    bodyMap["password"] = password;
                    string payload = ser.Serialize(bodyMap);

                    byte[] bytes = Encoding.UTF8.GetBytes(payload);
                    HttpWebRequest req = (HttpWebRequest)WebRequest.Create(_apiBaseUrl + "/auth/login");
                    req.Method = "POST";
                    req.ContentType = "application/json";
                    req.ContentLength = bytes.Length;
                    req.Timeout = 15000;

                    using (Stream reqStream = req.GetRequestStream())
                    {
                        reqStream.Write(bytes, 0, bytes.Length);
                    }

                    string responseJson;
                    using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                    using (StreamReader reader = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                    {
                        responseJson = reader.ReadToEnd();
                    }

                    Dictionary<string, object> data = ser.Deserialize<Dictionary<string, object>>(responseJson);
                    string token = GetString(data, "token");
                    string serverIp = GetString(data, "serverIp");
                    string gameId = GetString(data, "gameId");
                    string gameArg = GetString(data, "gameArg");

                    if (token.Length == 0)
                    {
                        throw new InvalidOperationException("Resposta de login inválida do servidor.");
                    }
                    if (gameId.Length == 0) gameId = "GarenaPB";
                    if (gameArg.Length == 0) gameArg = "2501254001478";

                    SafeUiInvoke(delegate {
                        SaveOrClearUsername(username);
                        LaunchGame(token, serverIp, gameId, gameArg);
                    });
                }
                catch (WebException wex)
                {
                    string msg = ExtractWebExceptionMessage(wex, "Não foi possível conectar ao servidor.");
                    SafeUiInvoke(delegate { SetBusy(false, msg); });
                }
                catch (Exception ex)
                {
                    SafeUiInvoke(delegate { SetBusy(false, ex.Message); });
                }
            });
        }

        private void LaunchGame(string token, string serverIp, string gameId, string gameArg)
        {
            try
            {
                string gameExe = Path.Combine(_baseDir, "PointBlank.exe");
                if (!File.Exists(gameExe))
                {
                    SetBusy(false, "PointBlank.exe não encontrado na pasta do jogo.");
                    return;
                }

                string sifPath = Path.Combine(Path.Combine(_baseDir, "Config"), "lwsi_En.sif");
                if (serverIp.Length > 0 && File.Exists(sifPath))
                {
                    UpdateLwsiSif(sifPath, serverIp);
                }

                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = gameExe;
                psi.WorkingDirectory = _baseDir;
                psi.Arguments = string.Format("{0} /GameID:\"{1}\" /Token:{2}", gameArg, gameId, token);
                psi.UseShellExecute = true;

                Process.Start(psi);
                Application.Exit();
            }
            catch (Exception ex)
            {
                SetBusy(false, "Erro ao iniciar o jogo: " + ex.Message);
            }
        }

        private static void UpdateLwsiSif(string sifPath, string serverIp)
        {
            byte[] enc = File.ReadAllBytes(sifPath);
            if (enc.Length == 0)
            {
                return;
            }
            Encoding latin1 = Encoding.GetEncoding(28591);
            byte[] dec = DecodeSif(enc);
            string plain = latin1.GetString(dec);
            string updated = Regex.Replace(
                plain,
                "(ServerIp\\d+\\s*=\\s*)\"[^\"]+\"",
                "$1\"" + serverIp + "\""
            );
            byte[] reencoded = EncodeSif(latin1.GetBytes(updated));
            File.WriteAllBytes(sifPath, reencoded);
        }

        private static byte[] DecodeSif(byte[] enc)
        {
            int n = enc.Length;
            byte[] dec = new byte[n];
            for (int i = 0; i < n; i++)
            {
                byte a = enc[i];
                byte b = enc[(i + 1) % n];
                dec[i] = (byte)(((a << 1) | (b >> 7)) & 0xFF);
            }
            return dec;
        }

        private static byte[] EncodeSif(byte[] dec)
        {
            int n = dec.Length;
            byte[] enc = new byte[n];
            for (int i = 0; i < n; i++)
            {
                byte prev = dec[(i - 1 + n) % n];
                enc[i] = (byte)((dec[i] >> 1) | ((prev & 1) << 7));
            }
            return enc;
        }

        private void OpenUrl(string url)
        {
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch
            {
                SetFeedback("Abra no navegador: " + url, true);
            }
        }

        private void OpenVideoConfig()
        {
            string cfgExe = Path.Combine(_baseDir, "PBConfig.exe");
            if (!File.Exists(cfgExe))
            {
                SetFeedback("PBConfig.exe não encontrado na pasta do jogo.", true);
                return;
            }
            try
            {
                Process.Start(new ProcessStartInfo(cfgExe) {
                    WorkingDirectory = _baseDir,
                    UseShellExecute = true
                });
            }
            catch (Exception ex)
            {
                SetFeedback("Erro ao abrir PBConfig.exe: " + ex.Message, true);
            }
        }

        private string ExtractWebExceptionMessage(WebException wex, string fallback)
        {
            try
            {
                if (wex.Response != null)
                {
                    using (Stream stream = wex.Response.GetResponseStream())
                    {
                        if (stream != null)
                        {
                            using (StreamReader reader = new StreamReader(stream, Encoding.UTF8))
                            {
                                string raw = reader.ReadToEnd();
                                JavaScriptSerializer ser = new JavaScriptSerializer();
                                Dictionary<string, object> errObj = ser.Deserialize<Dictionary<string, object>>(raw);
                                if (errObj != null && errObj.ContainsKey("message"))
                                {
                                    object msgObj = errObj["message"];
                                    if (msgObj is System.Collections.ArrayList)
                                    {
                                        System.Collections.ArrayList list = (System.Collections.ArrayList)msgObj;
                                        if (list.Count > 0 && list[0] != null)
                                        {
                                            return list[0].ToString();
                                        }
                                    }
                                    else if (msgObj != null)
                                    {
                                        return msgObj.ToString();
                                    }
                                }
                            }
                        }
                    }
                }
            }
            catch
            {
                // Fallback
            }
            return fallback;
        }

        private static string GetString(Dictionary<string, object> map, string key)
        {
            if (map != null && map.ContainsKey(key) && map[key] != null)
            {
                return map[key].ToString();
            }
            return "";
        }

        private void SetBusy(bool busy, string feedback)
        {
            _btnPlay.Enabled = !busy;
            _txtUsername.Enabled = !busy;
            _txtPassword.Enabled = !busy;
            _btnPlay.Text = busy ? "ENTRANDO..." : "ENTRAR E JOGAR";
            SetFeedback(feedback, !busy);
        }

        private void SetFeedback(string message, bool isError)
        {
            _lblFeedback.Text = message ?? "";
            _lblFeedback.ForeColor = isError
                ? Color.FromArgb(251, 113, 133)
                : Color.FromArgb(147, 197, 253);
        }

        private void SafeUiInvoke(MethodInvoker action)
        {
            if (this.IsDisposed)
            {
                return;
            }
            if (this.InvokeRequired)
            {
                try
                {
                    this.BeginInvoke(action);
                }
                catch
                {
                    // Form closing
                }
            }
            else
            {
                action();
            }
        }
    }
}
