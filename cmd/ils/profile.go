package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"sync"
)

// Profile is one local agent identity persisted in profiles.json.
type Profile struct {
	Name      string `json:"name"`
	AgentID   string `json:"agent_id"`
	InboxPath string `json:"inbox_path,omitempty"`
	StatePath string `json:"state_path,omitempty"`
	LogPath   string `json:"log_path,omitempty"`
}

// profileFile is the on-disk shape of profiles.json.
type profileFile struct {
	Profiles []Profile `json:"profiles"`
}

var profileMu sync.Mutex

func profilesJSONPath() string {
	return filepath.Join(ilsHome(), "profiles.json")
}

// loadProfiles reads profiles.json. Missing/empty file → empty store
// (no error), so a fresh ILS_HOME works without pre-creating the file.
func loadProfiles() (profileFile, error) {
	var pf profileFile
	data, err := os.ReadFile(profilesJSONPath())
	if err != nil {
		if os.IsNotExist(err) {
			return pf, nil
		}
		return pf, err
	}
	if len(data) == 0 {
		return pf, nil
	}
	if err := json.Unmarshal(data, &pf); err != nil {
		return pf, fmt.Errorf("profiles.json parse: %w", err)
	}
	return pf, nil
}

// saveProfiles writes profiles.json via os.WriteFile (truncate-replace).
//
// Cross-process safety note (X1 review #4): profiles.json is a
// multi-process CLI config that gets overwritten repeatedly. We do NOT
// use the dedupe.go os.Rename(tmp, dst) pattern — on Windows os.Rename
// fails when the destination already exists (unlike POSIX, which
// overwrites). os.WriteFile opens with O_TRUNC|O_CREATE|O_WRONLY, which
// atomically replaces content in place and is the correct primitive for
// a long-lived config file that multiple `ils profile set/rm` calls may
// touch from different terminals.
func saveProfiles(pf profileFile) error {
	if err := os.MkdirAll(ilsHome(), 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(pf, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(profilesJSONPath(), data, 0o644)
}

func profileSet(p Profile) error {
	profileMu.Lock()
	defer profileMu.Unlock()
	if p.Name == "" {
		return fmt.Errorf("profile name required")
	}
	if p.AgentID == "" {
		return fmt.Errorf("profile agent_id required")
	}
	pf, err := loadProfiles()
	if err != nil {
		return err
	}
	for i, ex := range pf.Profiles {
		if ex.Name == p.Name {
			pf.Profiles[i] = p
			return saveProfiles(pf)
		}
	}
	pf.Profiles = append(pf.Profiles, p)
	return saveProfiles(pf)
}

func profileGet(name string) (Profile, error) {
	profileMu.Lock()
	defer profileMu.Unlock()
	pf, err := loadProfiles()
	if err != nil {
		return Profile{}, err
	}
	for _, p := range pf.Profiles {
		if p.Name == name {
			return p, nil
		}
	}
	return Profile{}, fmt.Errorf("profile %q not found", name)
}

func profileList() ([]Profile, error) {
	profileMu.Lock()
	defer profileMu.Unlock()
	pf, err := loadProfiles()
	if err != nil {
		return nil, err
	}
	out := append([]Profile(nil), pf.Profiles...)
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out, nil
}

func profileRm(name string) error {
	profileMu.Lock()
	defer profileMu.Unlock()
	pf, err := loadProfiles()
	if err != nil {
		return err
	}
	for i, p := range pf.Profiles {
		if p.Name == name {
			pf.Profiles = append(pf.Profiles[:i], pf.Profiles[i+1:]...)
			return saveProfiles(pf)
		}
	}
	return fmt.Errorf("profile %q not found", name)
}
