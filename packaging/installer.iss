; Inno Setup 6. Dipanggil oleh packaging/build.ps1 dengan /DVersi=x.y.z
#ifndef Versi
  #error Jalankan lewat packaging/build.ps1
#endif

[Setup]
AppId={{6E0B7C1D-52F4-4F0B-9C52-3B7D1A9E44C8}
AppName=LoRa Campus Simulator
AppVersion={#Versi}
AppPublisher=Glenferdinza
AppPublisherURL=https://github.com/Glenferdinza/LoraSimCampus
DefaultDirName={autopf}\LoRa Campus Simulator
DefaultGroupName=LoRa Campus Simulator
DisableProgramGroupPage=yes
; Per pengguna: tidak perlu hak admin di laptop kampus
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
OutputDir=..\dist
OutputBaseFilename=LoRaCampusSimulator-Setup-{#Versi}
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\LoRaCampusSimulator.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"

[InstallDelete]
; Bersihkan pustaka versi lama saat memperbarui
Type: filesandordirs; Name: "{app}\_internal"

[Files]
Source: "..\dist\LoRaCampusSimulator\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\LoRa Campus Simulator"; Filename: "{app}\LoRaCampusSimulator.exe"
Name: "{autodesktop}\LoRa Campus Simulator"; Filename: "{app}\LoRaCampusSimulator.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\LoRaCampusSimulator.exe"; Description: "{cm:LaunchProgram,LoRa Campus Simulator}"; Flags: nowait postinstall skipifsilent

[Code]
function AdaWebView2: Boolean;
var v: String;
begin
  Result :=
    (RegQueryStringValue(HKLM32, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', v) and (v <> '') and (v <> '0.0.0.0')) or
    (RegQueryStringValue(HKCU, 'SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', v) and (v <> '') and (v <> '0.0.0.0'));
end;

function InitializeSetup: Boolean;
var kode: Integer;
begin
  Result := True;
  if not AdaWebView2 then begin
    Result := False;
    if SuppressibleMsgBox('This app needs Microsoft Edge WebView2 Runtime, which is not installed.' + #13#10 +
      'Open the Microsoft download page? Install it, then run this setup again.', mbConfirmation, MB_YESNO, IDNO) = IDYES then
      ShellExec('open', 'https://go.microsoft.com/fwlink/p/?LinkId=2124703', '', '', SW_SHOW, ewNoWait, kode);
  end;
end;
